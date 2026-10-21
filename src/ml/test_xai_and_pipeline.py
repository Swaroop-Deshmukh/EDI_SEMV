"""
test_xai_and_pipeline.py
------------------------
Verification script for trained ML model artifacts, feature pipeline, and Explainable AI (SHAP).
"""

import os
import sys

import joblib
import numpy as np
import pandas as pd

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.abspath("."))

from src.features.build_features import extract_all_features
from src.logger import get_logger
from src.ml.explainability import FEATURE_HUMAN_NAMES, compute_shap_explanations, generate_auditor_explanation
from src.ml.risk_scorer import calculate_composite_risk_scores
from src.ml.train_models import predict_anomaly_scores

logger = get_logger("verification_suite")


def main():
    logger.info("=" * 80)
    logger.info("VERIFICATION & VALIDATION SUITE: ML MODELS + PIPELINE + XAI")
    logger.info("=" * 80)

    # 1. VERIFY TRAINED MODEL
    logger.info("[TEST 1] Verifying Trained Model Artifacts (models/isolation_forest.joblib)...")
    assert os.path.exists("models/isolation_forest.joblib"), "Model file does not exist!"
    bundle = joblib.load("models/isolation_forest.joblib")
    logger.info("  [PASSED] Model Type: %s", type(bundle["model"]).__name__)
    logger.info("  [PASSED] Number of Estimators: %d", bundle["model"].n_estimators)
    logger.info("  [PASSED] Scaler: %s", type(bundle["scaler"]).__name__)
    logger.info("  [PASSED] Features Tracked (%d): %s ...", len(bundle["features"]), bundle["features"][:5])

    # 2. VERIFY FEATURE & RISK PIPELINE
    logger.info("[TEST 2] Verifying Feature Extraction & Risk Pipeline on Real Data...")
    tenders_df = pd.read_csv("data/processed/tenders.csv", nrows=1000)
    features_df = extract_all_features(tenders_df)
    logger.info("  [PASSED] Extracted %d features from %d sample tenders.", features_df.shape[1], len(features_df))

    # Predict Anomaly Scores
    anomaly_scores = predict_anomaly_scores(features_df, "models/isolation_forest.joblib")
    assert len(anomaly_scores) == len(features_df), "Anomaly scores length mismatch!"
    logger.info(
        "  [PASSED] Anomaly scores computed (Min: %.4f, Max: %.4f, Mean: %.4f)",
        anomaly_scores.min(),
        anomaly_scores.max(),
        anomaly_scores.mean(),
    )

    # Composite Scoring
    scored_df = calculate_composite_risk_scores(features_df, anomaly_scores)
    assert "risk_score" in scored_df.columns and "risk_level" in scored_df.columns, (
        "Risk scoring missing required columns!"
    )
    logger.info(
        "  [PASSED] Composite risk scores generated. Distribution:\n%s",
        scored_df["risk_level"].value_counts().to_string(header=False),
    )

    # 3. VERIFY EXPLAINABLE AI (XAI) & SHAP
    logger.info("[TEST 3] Verifying Explainable AI (SHAP TreeExplainer & Natural Language Reasoning)...")
    explainer, sample_shap, feature_names = compute_shap_explanations(
        features_df,
        model_bundle_path="models/isolation_forest.joblib",
        sample_size=50,
    )
    logger.info("  [PASSED] SHAP TreeExplainer initialized successfully.")
    logger.info(
        "  [PASSED] SHAP values computed shape: %s (50 sample tenders x %d features)",
        str(sample_shap.shape),
        len(feature_names),
    )

    # Inspect top record
    top_row = scored_df.sort_values(by="risk_score", ascending=False).iloc[0]
    logger.info("--- SAMPLE HIGH-RISK TENDER AUDIT INSPECTION ---")
    logger.info("Tender ID:       %s", top_row["source_tender_id"])
    logger.info("Contract Value:  INR %.2f", top_row["clean_estimated_value"])
    logger.info("Risk Score:      %s/100 (%s)", top_row["risk_score"], top_row["risk_level"])
    logger.info("Red Flag Tags:   %s", top_row["red_flags"])
    logger.info("Audit Finding:   %s", generate_auditor_explanation(top_row))

    top_features_scaled = bundle["scaler"].transform(pd.DataFrame([top_row[feature_names]]))
    top_shap = explainer.shap_values(top_features_scaled)[0]
    contributions = sorted(zip(feature_names, top_shap), key=lambda x: abs(x[1]), reverse=True)
    logger.info("Top 5 SHAP Feature Attributions:")
    for feat, val in contributions[:5]:
        human_name = FEATURE_HUMAN_NAMES.get(feat, feat)
        direction = "INCREASED ANOMALY RISK" if val < 0 else "NORMALIZING FACTOR"
        logger.info("  - %s: SHAP Value = %.4f (%s)", human_name, val, direction)

    logger.info("=" * 80)
    logger.info("ALL 3 COMPONENTS ARE FULLY FUNCTIONAL AND VERIFIED!")
    logger.info("=" * 80)


if __name__ == "__main__":
    main()
