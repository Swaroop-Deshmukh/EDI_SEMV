"""
train_models.py
---------------
Training and inference routines for unsupervised anomaly detection (Isolation Forest)
with RobustScaler feature normalization.

Model parameters are loaded from config/pipeline.yaml via src.config.
Artifacts are automatically versioned with training date and config hash, and the
exact training configuration is recorded next to the model.
"""

import hashlib
import json
import os
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import RobustScaler

from src.config import config
from src.logger import get_logger

logger = get_logger("train_models")

MODEL_FEATURES = [
    "log_estimated_value",
    "submission_window_days_imputed",
    "date_inversion_flag",
    "duration_days_clean",
    "buyer_value_zscore",
    "category_value_zscore",
    "num_tenderers_clean",
    "bidder_intensity_ratio",
    "method_risk_weight",
    "benford_anomaly_score",
    "splitting_risk_score",
    "is_single_bidder",
    "is_rushed_submission",
    "is_extremely_short_submission",
    "high_value_single_bidder",
    "is_published_weekend",
    "near_threshold_flag",
    "buyer_same_cat_recent_count",
]


def _prepare_feature_matrix(features_df: pd.DataFrame, feature_names: list[str]) -> pd.DataFrame:
    """Safely extracts and explicitly handles missing values across model features."""
    X = pd.DataFrame(index=features_df.index)
    for col in feature_names:
        if col in features_df.columns:
            X[col] = features_df[col]
        elif col == "submission_window_days_imputed" and "submission_window_days" in features_df.columns:
            median_val = features_df["submission_window_days"].dropna().median()
            val = 14.0 if pd.isna(median_val) else float(median_val)
            X[col] = features_df["submission_window_days"].fillna(val)
        elif col == "date_inversion_flag":
            X[col] = 0
        else:
            X[col] = 0.0
    return X.fillna(0.0)


def compute_model_config_hash(model_params: dict, feature_names: list[str]) -> str:
    """Generate deterministic SHA-256 hash of training parameters and feature set."""
    payload = {
        "params": model_params,
        "features": sorted(feature_names),
    }
    encoded = json.dumps(payload, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def train_isolation_forest(
    features_df: pd.DataFrame,
    contamination: float = None,
    n_estimators: int = None,
    model_save_path: str = None,
    model_cfg=None,
):
    """
    Trains an Isolation Forest anomaly detector on the engineered feature matrix.
    Saves scaler and model bundle to disk with automated versioning (date + config hash)
    and writes metadata configuration JSON next to the model.

    Returns:
      - trained model dict {model, scaler, feature_names, versioned_path, meta_path}
      - anomaly_scores array (0 to 1, where 1 is highest anomaly)
    """
    cfg = model_cfg or config.model.isolation_forest
    contam = contamination if contamination is not None else cfg.contamination
    n_est = n_estimators if n_estimators is not None else cfg.n_estimators

    models_dir = config.paths.models_dir
    models_dir.mkdir(parents=True, exist_ok=True)

    model_params = {
        "contamination": contam,
        "n_estimators": n_est,
        "max_samples": cfg.max_samples,
        "random_state": cfg.random_state,
    }
    cfg_hash = compute_model_config_hash(model_params, MODEL_FEATURES)
    date_str = datetime.now().strftime("%Y%m%d")

    canonical_save_path = Path(model_save_path) if model_save_path else models_dir / "isolation_forest.joblib"
    target_dir = canonical_save_path.parent
    target_dir.mkdir(parents=True, exist_ok=True)

    versioned_filename = f"isolation_forest_{date_str}_{cfg_hash[:8]}.joblib"
    versioned_save_path = target_dir / versioned_filename

    meta_filename = f"isolation_forest_{date_str}_{cfg_hash[:8]}_meta.json"
    versioned_meta_path = target_dir / meta_filename
    canonical_meta_path = target_dir / "isolation_forest_meta.json"

    X = _prepare_feature_matrix(features_df, MODEL_FEATURES)

    scaler = RobustScaler()
    X_scaled = scaler.fit_transform(X)

    iso_forest = IsolationForest(
        n_estimators=n_est,
        contamination=contam,
        max_samples=cfg.max_samples,
        random_state=cfg.random_state,
        n_jobs=-1,
    )

    iso_forest.fit(X_scaled)

    # Raw decision function: negative values indicate outliers
    raw_scores = iso_forest.decision_function(X_scaled)

    # Invert and normalize to [0, 1] range (1 = extreme outlier, 0 = normal)
    inv_scores = -raw_scores
    min_s, max_s = inv_scores.min(), inv_scores.max()
    norm_scores = (inv_scores - min_s) / (max_s - min_s + 1e-8)

    # Prepare model bundle
    bundle = {
        "model": iso_forest,
        "scaler": scaler,
        "features": MODEL_FEATURES,
        "min_score": float(min_s),
        "max_score": float(max_s),
        "version": versioned_filename,
        "config_hash": cfg_hash,
    }

    # Save versioned and canonical model bundles
    joblib.dump(bundle, versioned_save_path)
    joblib.dump(bundle, canonical_save_path)
    logger.info("Isolation Forest saved to %s (and canonical %s)", versioned_save_path.name, canonical_save_path.name)

    # Record training metadata next to model
    meta_info = {
        "model_filename": versioned_filename,
        "canonical_filename": canonical_save_path.name,
        "training_timestamp": datetime.now().isoformat(),
        "config_hash": cfg_hash,
        "model_type": "IsolationForest",
        "model_parameters": model_params,
        "training_rows": len(features_df),
        "feature_count": len(MODEL_FEATURES),
        "feature_names": MODEL_FEATURES,
        "score_distribution": {
            "min_raw_score": float(min_s),
            "max_raw_score": float(max_s),
            "mean_anomaly_score": round(float(norm_scores.mean()), 4),
        },
    }

    with open(versioned_meta_path, "w", encoding="utf-8") as f:
        json.dump(meta_info, f, indent=2)
    with open(canonical_meta_path, "w", encoding="utf-8") as f:
        json.dump(meta_info, f, indent=2)

    logger.info("Recorded training configuration to %s", versioned_meta_path.name)

    bundle["versioned_path"] = str(versioned_save_path)
    bundle["meta_path"] = str(versioned_meta_path)
    return bundle, norm_scores


def predict_anomaly_scores(
    features_df: pd.DataFrame,
    model_bundle_path: str = None,
) -> np.ndarray:
    """
    Loads saved model bundle and predicts normalized [0, 1] anomaly scores.
    """
    save_path = model_bundle_path or str(config.paths.models_dir / "isolation_forest.joblib")
    bundle = joblib.load(save_path)
    model = bundle["model"]
    scaler = bundle["scaler"]
    feature_names = bundle["features"]
    min_s = bundle["min_score"]
    max_s = bundle["max_score"]

    X = _prepare_feature_matrix(features_df, feature_names)
    X_scaled = scaler.transform(X)

    raw_scores = model.decision_function(X_scaled)
    inv_scores = -raw_scores
    norm_scores = (inv_scores - min_s) / (max_s - min_s + 1e-8)
    return np.clip(norm_scores, 0.0, 1.0)
