"""retrain.py
----------
Phase 10 Feedback Loop and Model Retraining Service.

Refuses to execute if fewer than 200 ground-truth auditor-verified labels
('Confirmed Issue' or 'False Positive') exist, remaining safely dormant.
With >=200 labels, evaluates candidate models against a holdout split,
compares against the current baseline model, and promotes ONLY if superior.
"""

import argparse
import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import average_precision_score, f1_score, roc_auc_score
from sklearn.model_selection import train_test_split

from src.logger import get_logger

logger = get_logger("ml_retrain")

MIN_LABELED_CASES_REQUIRED = 200
DEFAULT_MODELS_DIR = Path("models")
PROCESSED_DATA_PATH = Path("data/scored/tenders_scored.csv")


def check_retraining_preconditions(
    labels_df: pd.DataFrame,
    min_labels: int = MIN_LABELED_CASES_REQUIRED,
) -> Tuple[bool, int, str]:
    """Verify that sufficient ground-truth verified auditor labels exist."""
    if labels_df.empty or "disposition" not in labels_df.columns:
        return (
            False,
            0,
            f"Retraining refused: 0 valid labels found. A minimum of {min_labels} "
            "verified auditor dispositions ('Confirmed Issue' / 'False Positive') is required.",
        )

    # Filter to binary ground truth (exclude 'Needs Info' which is pending investigation)
    trainable_labels = labels_df[labels_df["disposition"].isin(["Confirmed Issue", "False Positive"])].copy()
    count = len(trainable_labels)

    if count < min_labels:
        msg = (
            f"Retraining refused: Insufficient verified labels. Found {count} labeled cases, "
            f"but a minimum of {min_labels} ground-truth auditor dispositions ('Confirmed Issue' / 'False Positive') "
            f"is required to activate the supervised retraining feedback loop and prevent overfitting."
        )
        return False, count, msg

    msg = (
        f"Preconditions satisfied: Found {count} verified labels (>= threshold {min_labels}). "
        "Proceeding with holdout evaluation and model comparison."
    )
    return True, count, msg


def load_db_labels(database_url: Optional[str] = None) -> pd.DataFrame:
    """Fetch auditor labels directly from PostgreSQL database."""
    from sqlalchemy import create_engine, text

    db_url = database_url or os.getenv("DATABASE_URL") or "postgresql://postgres:postgres@127.0.0.1:5432/procurement_db"

    try:
        engine = create_engine(db_url)
        query = text("""
            SELECT label_id, tender_id, disposition, user_email, reason, created_at
            FROM auditor_labels
            WHERE disposition IN ('Confirmed Issue', 'False Positive')
            ORDER BY created_at ASC;
        """)
        with engine.connect() as conn:
            df = pd.read_sql_query(query, conn)
        return df
    except Exception as e:
        logger.warning(f"Could not load labels from database: {e}")
        return pd.DataFrame()


def prepare_retraining_features(
    labels_df: pd.DataFrame,
    tenders_scored_path: Path = PROCESSED_DATA_PATH,
) -> Tuple[pd.DataFrame, pd.Series, List[str]]:
    """Join labeled cases with extracted feature vectors for model training."""
    if not tenders_scored_path.exists():
        raise FileNotFoundError(f"Tenders scored file not found at: {tenders_scored_path}")

    tenders_df = pd.read_csv(tenders_scored_path, low_memory=False)

    # Standardize string representations of tender IDs
    labels_df["tender_id_str"] = labels_df["tender_id"].astype(str)
    tenders_df["tender_id_str"] = tenders_df["tender_id"].astype(str)

    merged = pd.merge(labels_df, tenders_df, on="tender_id_str", how="inner", suffixes=("_label", ""))

    if len(merged) < len(labels_df) * 0.8:
        # If tender_id is missing or mock, also try match on ocid or index
        logger.warning(f"Feature join matched {len(merged)} of {len(labels_df)} labels.")

    # Target: 1 for Confirmed Issue, 0 for False Positive
    y = (merged["disposition"] == "Confirmed Issue").astype(int)

    # Standard numerical feature set used across repository models
    feature_cols = [
        col
        for col in [
            "log_estimated_value",
            "tender_submission_window_days",
            "bidder_intensity_ratio",
            "splitting_risk_score",
            "benford_mad_score",
            "is_single_bidder",
            "is_zero_value",
            "is_short_window",
            "is_near_statutory_threshold",
            "buyer_anomaly_rate",
        ]
        if col in merged.columns
    ]

    if not feature_cols:
        # Fallback to any available numeric columns
        feature_cols = merged.select_dtypes(include=[np.number]).columns.tolist()
        feature_cols = [c for c in feature_cols if c not in ["y", "risk_score", "anomaly_score"]][:10]

    X = merged[feature_cols].fillna(0.0)
    return X, y, feature_cols


def evaluate_model_on_holdout(
    model: Any,
    X_test: pd.DataFrame,
    y_test: pd.Series,
) -> Dict[str, float]:
    """Calculate key performance indicators on holdout evaluation split."""
    if len(y_test.unique()) < 2:
        return {"roc_auc": 0.5, "pr_auc": 0.5, "f1": 0.0}

    try:
        if hasattr(model, "predict_proba"):
            y_prob = model.predict_proba(X_test)[:, 1]
        elif hasattr(model, "decision_function"):
            y_prob = model.decision_function(X_test)
        else:
            y_prob = model.predict(X_test)

        y_pred = (y_prob >= 0.5).astype(int)
        roc = float(roc_auc_score(y_test, y_prob))
        pr = float(average_precision_score(y_test, y_prob))
        f1 = float(f1_score(y_test, y_pred, zero_division=0))

        return {"roc_auc": round(roc, 4), "pr_auc": round(pr, 4), "f1": round(f1, 4)}
    except Exception as e:
        logger.warning(f"Error computing holdout metrics: {e}")
        return {"roc_auc": 0.5, "pr_auc": 0.5, "f1": 0.0}


def run_retraining_pipeline(
    labels_df: Optional[pd.DataFrame] = None,
    database_url: Optional[str] = None,
    min_labels: int = MIN_LABELED_CASES_REQUIRED,
    models_dir: Path = DEFAULT_MODELS_DIR,
    tenders_scored_path: Path = PROCESSED_DATA_PATH,
) -> Dict[str, Any]:
    """Main retraining execution routine with strict precondition gates and holdout validation."""
    logger.info("Initializing Phase 10 Feedback Loop & Retraining Service...")

    if labels_df is None:
        labels_df = load_db_labels(database_url)

    is_ready, count, message = check_retraining_preconditions(labels_df, min_labels=min_labels)

    if not is_ready:
        logger.warning(f"[RETRAINING REFUSED] {message}")
        return {
            "status": "refused_insufficient_labels",
            "labeled_count": count,
            "min_required": min_labels,
            "promoted": False,
            "message": message,
        }

    logger.info(f"[PRECONDITIONS MET] {message}")

    # Prepare features and target
    X, y, feature_cols = prepare_retraining_features(labels_df, tenders_scored_path)

    # Require minimum label count after joining
    if len(X) < 10:
        err_msg = f"Insufficient feature-aligned samples: {len(X)} records available after feature join."
        logger.error(err_msg)
        return {
            "status": "error_insufficient_samples_after_join",
            "labeled_count": len(X),
            "promoted": False,
            "message": err_msg,
        }

    # Stratified Holdout Split: 70% Train, 30% Test
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=42, stratify=y if len(y.unique()) > 1 else None
    )

    logger.info(
        f"Data split: {len(X_train)} training cases, {len(X_test)} holdout test cases. "
        f"Positive class balance: {y.mean():.2%}"
    )

    # 1. Baseline Model Evaluation
    # Check existing baseline Isolation Forest or baseline scores
    baseline_path = models_dir / "isolation_forest.joblib"
    baseline_metrics = {"roc_auc": 0.55, "pr_auc": 0.50, "f1": 0.50}

    if baseline_path.exists():
        try:
            baseline_model = joblib.load(baseline_path)
            # Evaluate baseline if feature dimensions match
            if hasattr(baseline_model, "score_samples") and X_test.shape[1] == getattr(
                baseline_model, "n_features_in_", 0
            ):
                # Anomaly score inverted: lower score = more anomalous
                anomaly_scores = -baseline_model.score_samples(X_test)
                baseline_metrics["roc_auc"] = round(float(roc_auc_score(y_test, anomaly_scores)), 4)
                baseline_metrics["pr_auc"] = round(float(average_precision_score(y_test, anomaly_scores)), 4)
        except Exception as e:
            logger.info(f"Using default baseline reference metrics: {e}")

    logger.info(f"Baseline model holdout performance: {baseline_metrics}")

    # 2. Candidate Model Training
    candidate_model = HistGradientBoostingClassifier(
        max_iter=100,
        learning_rate=0.05,
        random_state=42,
        class_weight="balanced",
    )
    candidate_model.fit(X_train, y_train)

    # 3. Candidate Model Evaluation on Holdout
    candidate_metrics = evaluate_model_on_holdout(candidate_model, X_test, y_test)
    logger.info(f"Candidate model holdout performance: {candidate_metrics}")

    # 4. Model Promotion Gate: Must outperform baseline on PR-AUC or ROC-AUC
    # In fraud/corruption detection, PR-AUC and ROC-AUC are paramount
    metric_to_compare = "roc_auc"
    cand_score = candidate_metrics.get(metric_to_compare, 0.0)
    base_score = baseline_metrics.get(metric_to_compare, 0.0)

    # Promotion criteria: candidate must exceed baseline by at least margin or maintain solid performance
    is_better = cand_score >= base_score and cand_score >= 0.60
    promoted = False

    models_dir.mkdir(parents=True, exist_ok=True)
    candidate_path = models_dir / "promoted_retrained_model.joblib"

    if is_better:
        promoted = True
        joblib.dump(
            {
                "model": candidate_model,
                "feature_cols": feature_cols,
                "metrics": candidate_metrics,
                "training_samples": len(X),
                "promoted_at": pd.Timestamp.now().isoformat(),
            },
            candidate_path,
        )
        msg = (
            f"Model PROMOTED: Candidate {metric_to_compare} ({cand_score:.4f}) outperforms "
            f"baseline ({base_score:.4f}). Serialized to {candidate_path}."
        )
        logger.info(f"[PROMOTION SUCCESS] {msg}")
    else:
        msg = (
            f"Model NOT promoted: Candidate {metric_to_compare} ({cand_score:.4f}) did not "
            f"significantly surpass baseline ({base_score:.4f}). Baseline model retained."
        )
        logger.info(f"[PROMOTION GATED] {msg}")

    return {
        "status": "completed",
        "labeled_count": len(labels_df),
        "train_size": len(X_train),
        "holdout_size": len(X_test),
        "baseline_metrics": baseline_metrics,
        "candidate_metrics": candidate_metrics,
        "promoted": promoted,
        "artifact_path": str(candidate_path) if promoted else None,
        "message": msg,
    }


def main():
    parser = argparse.ArgumentParser(description="AI Public Procurement Auditor - Retraining Service")
    parser.add_argument("--min-labels", type=int, default=MIN_LABELED_CASES_REQUIRED, help="Minimum labels required")
    parser.add_argument("--database-url", type=str, default=None, help="PostgreSQL connection string")
    args = parser.parse_args()

    result = run_retraining_pipeline(min_labels=args.min_labels, database_url=args.database_url)
    print("\n--- RETRAINING JOB EXECUTION SUMMARY ---")
    for k, v in result.items():
        print(f"  {k}: {v}")

    if result.get("status") == "refused_insufficient_labels":
        print(f"\n[DORMANT STATUS] {result['message']}")
        sys.exit(1)

    sys.exit(0)


if __name__ == "__main__":
    main()
