"""
test_evaluation_and_shap.py
---------------------------
Unit tests for Phase 3 requirements:
1. SHAP driver extraction and plain-language rationale generation.
2. Risk band assignment (Low / Medium / High / Critical).
3. Random seed stability and weight sensitivity evaluations.
4. Ground-truth label benchmarking (unlabeled fallback and labeled metric calculation).
5. Population Stability Index (PSI) and Kolmogorov-Smirnov (KS) feature drift detection.
6. Model artifact versioning with configuration metadata.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from src.config import config
from src.features.build_features import extract_all_features
from src.ml.evaluate import (
    calculate_ks_distance,
    calculate_psi,
    check_feature_drift,
    evaluate_against_known_cases,
    evaluate_seed_stability,
    evaluate_weight_sensitivity,
)
from src.ml.explainability import (
    FEATURE_HUMAN_NAMES,
    extract_top_shap_drivers,
    generate_auditor_explanation,
)
from src.ml.risk_scorer import calculate_composite_risk_scores
from src.ml.train_models import (
    MODEL_FEATURES,
    compute_model_config_hash,
    train_isolation_forest,
)


@pytest.fixture
def sample_features_df():
    """Generates a clean minimal features DataFrame for testing."""
    np.random.seed(42)
    n = 100
    df = pd.DataFrame(
        {
            "tender_id": [f"T-{i}" for i in range(n)],
            "source_tender_id": [f"2021_PWD_{i}_1" for i in range(n)],
            "buyer_id": [f"B-{i % 5}" for i in range(n)],
            "clean_estimated_value": np.random.exponential(1_000_000, n),
            "log_estimated_value": np.random.uniform(5.0, 8.0, n),
            "submission_window_days": np.random.uniform(1.0, 30.0, n),
            "submission_window_days_imputed": np.random.uniform(1.0, 30.0, n),
            "date_inversion_flag": np.random.choice([0, 1], n, p=[0.8, 0.2]),
            "duration_days_clean": np.random.uniform(30.0, 180.0, n),
            "buyer_value_zscore": np.random.normal(0, 1, n),
            "category_value_zscore": np.random.normal(0, 1, n),
            "num_tenderers_clean": np.random.randint(1, 6, n),
            "bidder_intensity_ratio": np.random.uniform(0.1, 1.0, n),
            "method_risk_weight": np.random.choice([0.1, 0.5, 0.8], n),
            "benford_anomaly_score": np.random.uniform(0.0, 0.8, n),
            "splitting_risk_score": np.random.uniform(0.0, 0.8, n),
            "is_single_bidder": np.random.choice([0, 1], n, p=[0.8, 0.2]),
            "is_zero_bidder": np.zeros(n, dtype=int),
            "is_rushed_submission": np.random.choice([0, 1], n, p=[0.7, 0.3]),
            "is_extremely_short_submission": np.random.choice([0, 1], n, p=[0.9, 0.1]),
            "high_value_single_bidder": np.random.choice([0, 1], n, p=[0.95, 0.05]),
            "is_published_weekend": np.random.choice([0, 1], n, p=[0.85, 0.15]),
            "is_abnormally_long_window": np.zeros(n, dtype=int),
            "near_threshold_flag": np.random.choice([0, 1], n, p=[0.9, 0.1]),
            "buyer_same_cat_recent_count": np.random.randint(0, 4, n),
        }
    )
    return df


def test_shap_driver_extraction():
    """Verify top 3 SHAP drivers are correctly extracted with direction and magnitude."""
    mock_shap_row = np.array([-0.08, 0.05, -0.12, 0.01, -0.03] + [0.0] * (len(MODEL_FEATURES) - 5))
    drivers = extract_top_shap_drivers(mock_shap_row, MODEL_FEATURES, top_n=3)

    assert len(drivers) == 3
    # First driver should be the strongest anomaly driver (lowest negative value = -0.12)
    assert drivers[0]["feature"] == MODEL_FEATURES[2]
    assert drivers[0]["direction"] == "increases_anomaly_risk"
    assert drivers[0]["magnitude"] == 0.12
    assert drivers[0]["feature_name"] == FEATURE_HUMAN_NAMES[MODEL_FEATURES[2]]

    # Second driver should be -0.08
    assert drivers[1]["feature"] == MODEL_FEATURES[0]
    assert drivers[1]["direction"] == "increases_anomaly_risk"
    assert drivers[1]["magnitude"] == 0.08


def test_risk_band_mapping(sample_features_df):
    """Verify calibrated risk bands: Low (<30), Medium (30-54.9), High (55-74.9), Critical (>=75)."""
    n = len(sample_features_df)
    anomaly_scores = np.linspace(0.0, 1.0, n)
    scored = calculate_composite_risk_scores(sample_features_df, anomaly_scores)

    assert "risk_band" in scored.columns
    assert "risk_level" in scored.columns
    valid_bands = {"Low", "Medium", "High", "Critical"}
    assert set(scored["risk_band"].unique()).issubset(valid_bands)

    # Check boundary consistency
    for _, row in scored.iterrows():
        s = row["risk_score"]
        b = row["risk_band"]
        if s >= 75.0:
            assert b == "Critical"
        elif s >= 55.0:
            assert b == "High"
        elif s >= 30.0:
            assert b == "Medium"
        else:
            assert b == "Low"


def test_auditor_explanation_uses_unusual_pattern_language():
    """Verify rationale uses risk indicator language and never outputs fraud or corruption."""
    row = pd.Series(
        {
            "clean_estimated_value": 15_000_000,
            "is_single_bidder": 1,
            "date_inversion_flag": 1,
            "is_extremely_short_submission": 0,
            "is_rushed_submission": 0,
            "is_published_weekend": 1,
            "splitting_risk_score": 0.7,
            "buyer_same_cat_recent_count": 3,
            "benford_anomaly_score": 0.8,
            "buyer_value_zscore": 3.0,
        }
    )
    mock_drivers = [
        {"feature_name": "Bidding Window Duration (Imputed)", "direction": "increases_anomaly_risk"},
        {"feature_name": "Procurement Method Procedural Risk", "direction": "increases_anomaly_risk"},
    ]
    explanation = generate_auditor_explanation(row, shap_drivers=mock_drivers)

    # Check for Rule 7 compliance
    lower_exp = explanation.lower()
    assert "fraud" not in lower_exp
    assert "corrupt" not in lower_exp
    assert "bribe" not in lower_exp
    # Verify indicator presence
    assert "risk indicator" in lower_exp or "pattern" in lower_exp or "anomaly" in lower_exp


def test_seed_stability_evaluation(sample_features_df):
    """Verify stability evaluation across random seeds."""
    res = evaluate_seed_stability(sample_features_df, seeds=[42, 123], top_k=20, n_estimators=50)
    assert res["seeds_tested"] == [42, 123]
    assert 0.0 <= res["mean_spearman_rank_correlation"] <= 1.0
    assert 0.0 <= res["mean_top_k_jaccard_overlap"] <= 1.0
    assert res["stability_assessment"] in ["High Stability", "Moderate Stability", "Low Stability"]


def test_weight_sensitivity_evaluation(sample_features_df):
    """Verify sensitivity evaluation against alternative weighting scenarios."""
    anomaly_scores = np.random.uniform(0, 1, len(sample_features_df))
    res = evaluate_weight_sensitivity(sample_features_df, anomaly_scores, top_k=20)

    assert "baseline_weights" in res
    assert "scenarios" in res
    assert 0.0 <= res["mean_rank_correlation_to_baseline"] <= 1.0
    assert 0.0 <= res["mean_top_k_retention_pct"] <= 100.0


def test_ground_truth_unlabeled_fallback(tmp_path):
    """Verify unlabeled benchmark returns 'not computable yet' and creates template."""
    dummy_labels_path = tmp_path / "known_cases.csv"
    dummy_scored = pd.DataFrame({"tender_id": ["T-1", "T-2"], "risk_score": [80.0, 20.0]})

    res = evaluate_against_known_cases(dummy_scored, labels_file=dummy_labels_path)
    assert res["status"] == "not computable yet"
    assert res["precision"] == "not computable yet"
    assert res["recall"] == "not computable yet"
    assert dummy_labels_path.exists()


def test_ground_truth_labeled_metrics(tmp_path):
    """Verify precision/recall calculation when labels are present."""
    labels_path = tmp_path / "known_cases.csv"
    pd.DataFrame(
        {
            "tender_id": ["T-1", "T-2", "T-3", "T-4"],
            "label": [1, 1, 0, 0],
            "source": ["CAG_2021", "CVC_2020", "Clean_Control", "Clean_Control"],
        }
    ).to_csv(labels_path, index=False)

    scored_df = pd.DataFrame(
        {
            "tender_id": ["T-1", "T-2", "T-3", "T-4"],
            "risk_score": [
                85.0,
                70.0,
                60.0,
                20.0,
            ],  # At threshold 55: T-1, T-2, T-3 predicted 1 (2 TP, 1 FP, 0 FN, 1 TN)
        }
    )

    res = evaluate_against_known_cases(scored_df, labels_file=labels_path, threshold_score=55.0)
    assert res["status"] == "computed"
    assert res["labeled_cases_matched"] == 4
    assert pytest.approx(res["precision"], 0.01) == 2 / 3  # 0.6667
    assert pytest.approx(res["recall"], 0.01) == 1.0  # 2 / 2
    assert res["confusion_matrix"]["tp"] == 2
    assert res["confusion_matrix"]["fp"] == 1


def test_feature_drift_detection():
    """Verify PSI and KS calculation on stable vs shifted distributions."""
    np.random.seed(42)
    b = np.random.normal(10.0, 2.0, 1000)
    c_stable = np.random.normal(10.0, 2.0, 1000)
    c_shifted = np.random.normal(15.0, 2.0, 1000)

    # 1. Stable comparison
    psi_stable = calculate_psi(b, c_stable)
    ks_stable = calculate_ks_distance(b, c_stable)
    assert psi_stable < 0.10
    assert ks_stable < 0.10

    # 2. Shifted comparison
    psi_shifted = calculate_psi(b, c_shifted)
    ks_shifted = calculate_ks_distance(b, c_shifted)
    assert psi_shifted >= 0.25
    assert ks_shifted > 0.50

    # 3. DataFrame drift check
    df_base = pd.DataFrame({"log_estimated_value": b, "buyer_value_zscore": b})
    df_curr = pd.DataFrame({"log_estimated_value": c_shifted, "buyer_value_zscore": b})

    drift_res = check_feature_drift(df_base, df_curr, feature_cols=["log_estimated_value", "buyer_value_zscore"])
    assert drift_res["overall_status"] == "DRIFT_DETECTED"
    assert "log_estimated_value" in drift_res["drifting_features"]
    assert "buyer_value_zscore" not in drift_res["drifting_features"]


def test_model_artifact_versioning(sample_features_df, tmp_path):
    """Verify model artifacts are versioned with date and config hash and meta JSON is saved."""
    save_path = tmp_path / "models" / "isolation_forest.joblib"
    bundle, scores = train_isolation_forest(
        sample_features_df,
        n_estimators=10,
        model_save_path=str(save_path),
    )

    assert "version" in bundle
    assert "config_hash" in bundle
    assert Path(bundle["versioned_path"]).exists()
    assert Path(bundle["meta_path"]).exists()

    # Verify metadata JSON contents
    with open(bundle["meta_path"], "r", encoding="utf-8") as f:
        meta = json.load(f)

    assert meta["model_type"] == "IsolationForest"
    assert meta["training_rows"] == len(sample_features_df)
    assert meta["config_hash"] == bundle["config_hash"]
    assert meta["model_parameters"]["n_estimators"] == 10
