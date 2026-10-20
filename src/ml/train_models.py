"""
train_models.py
---------------
Training and inference routines for unsupervised anomaly detection (Isolation Forest)
with RobustScaler feature normalization.

Model parameters are loaded from config/pipeline.yaml via src.config.
"""

import os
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


def train_isolation_forest(
    features_df: pd.DataFrame,
    contamination: float = None,
    n_estimators: int = None,
    model_save_path: str = None,
    model_cfg=None,
):
    """
    Trains an Isolation Forest anomaly detector on the engineered feature matrix.
    Saves scaler and model bundle to disk.
    Returns:
      - trained model dict {model, scaler, feature_names}
      - anomaly_scores array (0 to 1, where 1 is highest anomaly)
    """
    cfg = model_cfg or config.model.isolation_forest
    contam = contamination if contamination is not None else cfg.contamination
    n_est = n_estimators if n_estimators is not None else cfg.n_estimators
    save_path = model_save_path or str(config.paths.models_dir / "isolation_forest.joblib")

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

    # Save model bundle
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    bundle = {
        "model": iso_forest,
        "scaler": scaler,
        "features": MODEL_FEATURES,
        "min_score": float(min_s),
        "max_score": float(max_s),
    }
    joblib.dump(bundle, save_path)
    logger.info("Isolation Forest trained and saved to %s", save_path)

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
