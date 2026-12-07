"""
explainability.py
-----------------
Explainable AI (XAI) and SHAP feature attribution module for public procurement
anomaly detection.

Features:
1. Batch computation of SHAP values using TreeExplainer for Isolation Forest.
2. Extraction and formatting of top N SHAP drivers (feature name, magnitude, direction).
3. Dynamic generation of plain-language auditor rationales from top SHAP drivers
   and forensic indicators using "risk indicator" and "unusual pattern" language.
"""

import json
from typing import Any, List, Tuple

import joblib
import numpy as np
import pandas as pd
import shap

from src.logger import get_logger

logger = get_logger("explainability")

FEATURE_HUMAN_NAMES = {
    "log_estimated_value": "Contract Estimated Value",
    "submission_window_days": "Bidding Window Duration",
    "submission_window_days_imputed": "Bidding Window Duration (Imputed)",
    "date_inversion_flag": "Timeline Anomaly: Bid Opening Date Precedes Publication Date",
    "duration_days_clean": "Contract Execution Period",
    "buyer_value_zscore": "Tender Value Deviation from Buyer Department Median",
    "category_value_zscore": "Tender Value Deviation from Category Median",
    "num_tenderers_clean": "Number of Competing Tenderers",
    "bidder_intensity_ratio": "Competition-to-Contract Value Ratio",
    "method_risk_weight": "Procurement Method Procedural Risk",
    "benford_anomaly_score": "Benford's Law First-Digit Distribution Anomaly",
    "splitting_risk_score": "Contract Splitting / Threshold Avoidance Pattern",
    "is_single_bidder": "Single Bidder Participation Indicator",
    "is_rushed_submission": "Rushed Submission Window (< 7 Days)",
    "is_extremely_short_submission": "Critically Compressed Window (< 3 Days)",
    "high_value_single_bidder": "Single Bidder on High-Value Tender (>= ₹1 Cr)",
    "is_published_weekend": "Tender Published on Weekend / Non-Working Day",
    "near_threshold_flag": "Value Sits Immediately Below Statutory Approval Cutoff",
    "buyer_same_cat_recent_count": "Multiple Same-Category Tenders by Buyer in Rolling Window",
}


def compute_all_shap_values(
    model,
    scaler,
    feature_names: List[str],
    features_df: pd.DataFrame,
    batch_size: int = 5000,
) -> np.ndarray:
    """
    Computes SHAP values across all rows in features_df in manageable batches.
    Returns 2D numpy array of shape (n_samples, n_features).
    """
    logger.info("Computing batch SHAP values for %d tenders (batch_size=%d)...", len(features_df), batch_size)
    from src.ml.train_models import _prepare_feature_matrix

    X = _prepare_feature_matrix(features_df, feature_names)
    X_scaled = scaler.transform(X)

    explainer = shap.TreeExplainer(model)
    n_samples = len(X_scaled)
    all_shap = []

    for start_idx in range(0, n_samples, batch_size):
        end_idx = min(start_idx + batch_size, n_samples)
        batch = X_scaled[start_idx:end_idx]
        batch_shap = explainer.shap_values(batch)
        all_shap.append(batch_shap)

    result = np.vstack(all_shap)
    logger.info("SHAP values computation completed: matrix shape %s.", str(result.shape))
    return result


def extract_top_shap_drivers(
    shap_row: np.ndarray,
    feature_names: List[str],
    top_n: int = 3,
) -> List[dict[str, Any]]:
    """
    Extracts top N features driving anomaly risk for a single sample.
    In Isolation Forest TreeExplainer, negative SHAP values pull decision scores
    lower (toward outlier/anomaly).
    """
    # Sort primarily by negative SHAP values (strongest anomaly push), then absolute magnitude
    ranked_indices = sorted(
        range(len(shap_row)),
        key=lambda i: (shap_row[i] < 0, abs(shap_row[i])),
        reverse=True,
    )[:top_n]

    drivers = []
    for idx in ranked_indices:
        feat = feature_names[idx]
        val = float(shap_row[idx])
        direction = "increases_anomaly_risk" if val < 0 else "reduces_anomaly_risk"
        drivers.append(
            {
                "feature": feat,
                "feature_name": FEATURE_HUMAN_NAMES.get(feat, feat),
                "magnitude": round(abs(val), 4),
                "shap_value": round(val, 4),
                "direction": direction,
            }
        )
    return drivers


def generate_auditor_explanation(row: pd.Series, shap_drivers: List[dict] = None) -> str:
    """
    Generates a concise, plain-English explanation of unusual patterns and risk indicators
    incorporating top SHAP drivers and statutory forensic heuristics.
    Strictly uses 'risk indicator' and 'unusual pattern' language.
    """
    reasons = []

    # 1. SHAP-driven key risk indicators (features that pushed anomaly score higher)
    if shap_drivers:
        risk_increasing = [d for d in shap_drivers if d.get("direction") == "increases_anomaly_risk"]
        if risk_increasing:
            top_driver_names = [d["feature_name"] for d in risk_increasing[:2]]
            reasons.append(f"Primary model risk indicators: {', '.join(top_driver_names)}")

    # 2. Procedural & competition indicators
    if row.get("is_zero_bidder", 0) == 1:
        reasons.append("Zero tenderers recorded upon bid opening")
    elif row.get("is_single_bidder", 0) == 1:
        if row.get("clean_estimated_value", 0) >= 10_000_000:
            reasons.append(
                f"Single-bidder participation pattern on a high-value contract (₹{row.get('clean_estimated_value', 0):,.0f})"
            )
        else:
            reasons.append("Single-bidder participation pattern observed")

    # 3. Timing indicators
    if row.get("date_inversion_flag", 0) == 1:
        reasons.append("Unusual timeline pattern: recorded bid opening date precedes publication date")
    elif row.get("is_extremely_short_submission", 0) == 1 and pd.notna(row.get("submission_window_days")):
        reasons.append(
            f"Compressed submission window of {row.get('submission_window_days', 0):.1f} days (standard is 14–30 days)"
        )
    elif row.get("is_rushed_submission", 0) == 1 and pd.notna(row.get("submission_window_days")):
        reasons.append(f"Shortened submission window of {row.get('submission_window_days', 0):.1f} days")

    if row.get("is_published_weekend", 0) == 1:
        reasons.append("Published on a weekend / non-working day")

    # 4. Forensic splitting & Benford patterns
    if row.get("splitting_risk_score", 0) > 0.5:
        reasons.append(
            f"Potential contract splitting indicator: value (₹{row.get('clean_estimated_value', 0):,.0f}) is near statutory approval threshold with {int(row.get('buyer_same_cat_recent_count', 0))} similar tenders in rolling window"
        )
    if row.get("benford_anomaly_score", 0) > 0.6:
        reasons.append("First-digit budget profile exhibits unusual deviation from Benford's Law distribution")

    if row.get("buyer_value_zscore", 0) > 2.5:
        reasons.append(
            f"Contract value is {row.get('buyer_value_zscore', 0):.1f} standard deviations above normal for this procuring entity"
        )

    if not reasons:
        return "Standard compliant tender with no critical procedural or statistical deviations detected."

    return "; ".join(reasons) + "."


def compute_shap_explanations(
    features_df: pd.DataFrame,
    model_bundle_path: str = "models/isolation_forest.joblib",
    sample_size: int = 200,
):
    """
    Backwards-compatible helper computing SHAP values on a sample slice.
    """
    bundle = joblib.load(model_bundle_path)
    model = bundle["model"]
    scaler = bundle["scaler"]
    feature_names = bundle["features"]

    from src.ml.train_models import _prepare_feature_matrix

    X = _prepare_feature_matrix(features_df, feature_names)
    X_scaled = scaler.transform(X)

    explainer = shap.TreeExplainer(model)

    if len(X_scaled) > sample_size:
        sample_indices = np.random.RandomState(42).choice(len(X_scaled), sample_size, replace=False)
        shap_values = explainer.shap_values(X_scaled[sample_indices])
    else:
        shap_values = explainer.shap_values(X_scaled)

    return explainer, shap_values, feature_names
