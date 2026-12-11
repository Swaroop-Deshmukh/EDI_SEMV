"""Real-time scoring service for new tender notices using stored Isolation Forest and SHAP."""

import os
from typing import Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
import shap

from backend.core.config import settings
from backend.core.logging import get_logger
from backend.schemas.scoring import FeatureDriverExplanation, TenderScoreRequest, TenderScoreResponse
from src.config import config
from src.ml.explainability import FEATURE_HUMAN_NAMES

logger = get_logger("scoring_service")

# Global singleton model cache
_MODEL_CACHE: Optional[Dict] = None
_EXPLAINER_CACHE: Optional[shap.TreeExplainer] = None


def get_loaded_model() -> Dict:
    """Load model artifact from disk into memory with caching."""
    global _MODEL_CACHE, _EXPLAINER_CACHE
    if _MODEL_CACHE is None:
        model_path = settings.MODEL_PATH
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model artifact not found at {model_path}")
        logger.info("Loading Isolation Forest model from: %s", model_path)
        _MODEL_CACHE = joblib.load(model_path)
        _EXPLAINER_CACHE = shap.TreeExplainer(_MODEL_CACHE["model"])
    return _MODEL_CACHE


def derive_features(request: TenderScoreRequest, feature_names: List[str]) -> pd.DataFrame:
    """Derive the 18 normalized features required by the Isolation Forest model."""
    est_val = max(0.0, request.estimated_value or 0.0)
    log_val = np.log10(est_val + 1.0) if est_val > 0 else 0.0

    sub_days = request.submission_window_days if request.submission_window_days is not None else 30.0
    num_bids = request.number_of_tenderers if request.number_of_tenderers is not None else 3
    duration = request.duration_days if request.duration_days is not None else 30
    inversion = request.date_inversion_flag or 0
    weekend = request.is_published_weekend or 0

    is_single = 1 if num_bids == 1 else 0
    is_rushed = 1 if sub_days < 7.0 else 0
    is_extremely_short = 1 if sub_days < 3.0 else 0
    high_val_single = 1 if (is_single == 1 and est_val >= 10_000_000.0) else 0

    method_weight_map = {
        "Open Tender": 0.1,
        "Limited": 0.5,
        "Single": 0.8,
        "Auction": 0.2,
        "Global Tenders": 0.1,
        "Unknown": 0.3,
    }
    method_weight = method_weight_map.get(request.procurement_method, 0.4)

    row = {
        "log_estimated_value": log_val,
        "submission_window_days_imputed": sub_days,
        "date_inversion_flag": inversion,
        "duration_days_clean": duration,
        "buyer_value_zscore": 0.0,
        "category_value_zscore": 0.0,
        "num_tenderers_clean": float(num_bids),
        "bidder_intensity_ratio": 1.0 / max(num_bids, 1),
        "method_risk_weight": method_weight,
        "benford_anomaly_score": 0.0,
        "splitting_risk_score": 0.0,
        "is_single_bidder": is_single,
        "is_rushed_submission": is_rushed,
        "is_extremely_short_submission": is_extremely_short,
        "high_value_single_bidder": high_val_single,
        "is_published_weekend": weekend,
        "near_threshold_flag": 0,
        "buyer_same_cat_recent_count": 0,
    }

    df = pd.DataFrame([row])
    # Align exact column order
    return df[feature_names]


def score_single_tender(request: TenderScoreRequest) -> TenderScoreResponse:
    """Evaluate and explain a single tender notice against the trained pipeline."""
    model_bundle = get_loaded_model()
    features = model_bundle["features"]
    model = model_bundle["model"]
    scaler = model_bundle.get("scaler")
    min_score = model_bundle.get("min_score", -0.20)
    max_score = model_bundle.get("max_score", 0.16)
    model_version = model_bundle.get("version", "1.0.0")

    # 1. Feature extraction
    feat_df = derive_features(request, features)

    # 2. ML Inference
    if scaler is not None:
        X_scaled = pd.DataFrame(scaler.transform(feat_df), columns=features)
    else:
        X_scaled = feat_df

    dec_val = model.decision_function(X_scaled.values)[0]
    denom = max_score - min_score if (max_score - min_score) != 0 else 1.0
    norm_ml_score = float(np.clip((max_score - dec_val) / denom, 0.0, 1.0))

    # 3. Component Breakdown (using config rules)
    scoring_cfg = config.scoring
    w = scoring_cfg.weights
    r = scoring_cfg.rules

    ml_comp = norm_ml_score * 100.0

    comp_score = (
        feat_df["is_single_bidder"].iloc[0] * r.competition.single_bidder
        + (1 if feat_df["num_tenderers_clean"].iloc[0] == 0 else 0) * r.competition.zero_bidder
        + feat_df["high_value_single_bidder"].iloc[0] * r.competition.high_value_single_bidder
        + feat_df["method_risk_weight"].iloc[0] * r.competition.method_risk_weight
    )
    comp_comp = float(np.clip(comp_score, 0.0, 100.0))

    is_abnormally_long = 1 if float(feat_df["submission_window_days_imputed"].iloc[0]) > 180.0 else 0
    timing_score = (
        feat_df["is_extremely_short_submission"].iloc[0] * r.timing.extremely_short_submission
        + (feat_df["is_rushed_submission"].iloc[0] and not feat_df["is_extremely_short_submission"].iloc[0])
        * r.timing.rushed_submission
        + feat_df["date_inversion_flag"].iloc[0] * r.timing.date_inversion
        + feat_df["is_published_weekend"].iloc[0] * r.timing.published_weekend
        + is_abnormally_long * r.timing.abnormally_long_window
    )
    timing_comp = float(np.clip(timing_score, 0.0, 100.0))

    forensic_comp = 0.0

    model_w = getattr(w, "model", getattr(w, "ml_anomaly", 0.35))
    proc_w = getattr(w, "procurement", getattr(w, "competition", 0.25))
    timing_w = getattr(w, "timing", 0.20)
    forensic_w = getattr(w, "forensic", 0.20)

    composite_score = model_w * ml_comp + proc_w * comp_comp + timing_w * timing_comp + forensic_w * forensic_comp
    risk_score = round(float(np.clip(composite_score, 0.0, 100.0)), 1)

    # 4. Risk Band Calibration
    rb = scoring_cfg.risk_bands
    crit_cut = getattr(rb, "critical_cutoff", getattr(rb, "critical_min", 75.0))
    high_cut = getattr(rb, "high_cutoff", getattr(rb, "high_min", 55.0))
    med_cut = getattr(rb, "medium_cutoff", getattr(rb, "medium_min", 30.0))

    if risk_score >= crit_cut:
        risk_band = "Critical"
    elif risk_score >= high_cut:
        risk_band = "High"
    elif risk_score >= med_cut:
        risk_band = "Medium"
    else:
        risk_band = "Low"

    # 5. Red Flags
    red_flags_list = []
    if feat_df["date_inversion_flag"].iloc[0] == 1:
        red_flags_list.append("DATE_INVERSION_DETECTED")
    if feat_df["is_single_bidder"].iloc[0] == 1:
        red_flags_list.append("SINGLE_BIDDER")
    if feat_df["is_extremely_short_submission"].iloc[0] == 1:
        red_flags_list.append("ABNORMALLY_SHORT_WINDOW")
    elif feat_df["is_rushed_submission"].iloc[0] == 1:
        red_flags_list.append("RUSHED_SUBMISSION")
    if feat_df["high_value_single_bidder"].iloc[0] == 1:
        red_flags_list.append("HIGH_VALUE_SINGLE_BIDDER")

    red_flags_str = "; ".join(red_flags_list) if red_flags_list else "NONE"

    # 6. SHAP Drivers
    global _EXPLAINER_CACHE
    if _EXPLAINER_CACHE is None:
        _EXPLAINER_CACHE = shap.TreeExplainer(model)

    shap_vals = _EXPLAINER_CACHE.shap_values(X_scaled.values)[0]
    top_indices = np.argsort(np.abs(shap_vals))[::-1][:3]

    top_drivers = []
    driver_names = []
    for rank, idx in enumerate(top_indices, start=1):
        feat = features[idx]
        sv = float(shap_vals[idx])
        direction = "increases_anomaly_risk" if sv < 0 else "reduces_anomaly_risk"
        display_name = FEATURE_HUMAN_NAMES.get(feat, feat.replace("_", " ").title())
        top_drivers.append(
            FeatureDriverExplanation(
                feature=feat,
                feature_name=display_name,
                direction=direction,
                magnitude=round(abs(sv), 4),
                rank=rank,
            )
        )
        driver_names.append(display_name)

    explanation = f"Primary model risk indicators: {', '.join(driver_names)}."

    return TenderScoreResponse(
        risk_score=risk_score,
        risk_band=risk_band,
        model_version=model_version,
        score_ml_component=round(ml_comp, 1),
        score_competition_component=round(comp_comp, 1),
        score_timing_component=round(timing_comp, 1),
        score_forensic_component=round(forensic_comp, 1),
        red_flags=red_flags_str,
        audit_explanation=explanation,
        top_drivers=top_drivers,
    )
