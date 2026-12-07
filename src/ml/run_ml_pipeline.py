"""
run_ml_pipeline.py
------------------
Executes the unsupervised ML and forensic scoring pipeline:
1. Loads cleaned tender records from data/processed/.
2. Builds feature matrices (timing, competition, Benford's Law, contract splitting).
3. Trains or executes the Isolation Forest anomaly detector with automatic artifact versioning.
4. Computes batch SHAP values across all rows and extracts top 3 contributing drivers.
5. Calculates composite 0-100 procurement risk scores and assigns categorical risk bands.
6. Generates SHAP-driven plain-language auditor rationales using 'unusual pattern' language.
7. Saves output to data/scored/tenders_scored.csv and writes audit validation report.
"""

import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

from src.config import config
from src.features.build_features import extract_all_features
from src.logger import get_logger
from src.ml.explainability import (
    compute_all_shap_values,
    extract_top_shap_drivers,
    generate_auditor_explanation,
)
from src.ml.risk_scorer import calculate_composite_risk_scores
from src.ml.train_models import train_isolation_forest

logger = get_logger("ml_pipeline")


def run_pipeline(cfg=None):
    pipeline_cfg = cfg or config
    start_time = time.time()
    logger.info("=" * 70)
    logger.info("AI Public Procurement Auditor — Machine Learning Pipeline")
    logger.info("=" * 70)

    # 1. Load Data
    tenders_path = pipeline_cfg.paths.processed_dir / "tenders.csv"
    buyers_path = pipeline_cfg.paths.processed_dir / "buyers.csv"

    if not tenders_path.exists():
        logger.error("Tenders dataset not found at %s", tenders_path)
        raise FileNotFoundError(f"Tenders dataset not found at {tenders_path}")

    logger.info("[1/6] Loading processed datasets from %s...", tenders_path)
    tenders_df = pd.read_csv(tenders_path, low_memory=False)
    buyers_df = pd.read_csv(buyers_path, low_memory=False) if buyers_path.exists() else None

    logger.info("Loaded %d tenders across %d buyers.", len(tenders_df), tenders_df["buyer_id"].nunique())

    # 2. Feature Engineering
    logger.info("[2/6] Engineering forensic & anomaly features (Timing, Competition, Benford, Contract Splitting)...")
    features_df = extract_all_features(tenders_df, features_cfg=pipeline_cfg.features)
    logger.info("Engineered %d total features.", features_df.shape[1])

    # 3. Train Isolation Forest (versioned artifact + config recording)
    logger.info("[3/6] Training Isolation Forest anomaly detection model...")
    model_save_path = str(pipeline_cfg.paths.models_dir / "isolation_forest.joblib")
    model_bundle, anomaly_scores = train_isolation_forest(
        features_df,
        model_save_path=model_save_path,
        model_cfg=pipeline_cfg.model.isolation_forest,
    )

    # 4. Batch SHAP feature attribution
    logger.info("[4/6] Computing batch SHAP feature attributions across all tenders...")
    feature_names = model_bundle["features"]
    shap_matrix = compute_all_shap_values(
        model=model_bundle["model"],
        scaler=model_bundle["scaler"],
        feature_names=feature_names,
        features_df=features_df,
        batch_size=pipeline_cfg.shap.batch_size,
    )

    # Extract top 3 drivers per row
    logger.info("Extracting top 3 SHAP drivers per tender...")
    shap_drivers_json = []
    d1_feat, d1_mag, d1_dir = [], [], []
    d2_feat, d2_mag, d2_dir = [], [], []
    d3_feat, d3_mag, d3_dir = [], [], []

    for i in range(len(features_df)):
        drivers = extract_top_shap_drivers(shap_matrix[i], feature_names, top_n=pipeline_cfg.shap.top_n_drivers)
        shap_drivers_json.append(json.dumps(drivers))

        d1 = drivers[0] if len(drivers) > 0 else {}
        d2 = drivers[1] if len(drivers) > 1 else {}
        d3 = drivers[2] if len(drivers) > 2 else {}

        d1_feat.append(d1.get("feature", "none"))
        d1_mag.append(d1.get("magnitude", 0.0))
        d1_dir.append(d1.get("direction", "neutral"))

        d2_feat.append(d2.get("feature", "none"))
        d2_mag.append(d2.get("magnitude", 0.0))
        d2_dir.append(d2.get("direction", "neutral"))

        d3_feat.append(d3.get("feature", "none"))
        d3_mag.append(d3.get("magnitude", 0.0))
        d3_dir.append(d3.get("direction", "neutral"))

    # 5. Composite Risk Scoring & XAI
    logger.info("[5/6] Computing calibrated 0-100 composite risk scores & risk bands...")
    scored_df = calculate_composite_risk_scores(
        features_df,
        anomaly_scores,
        scoring_cfg=pipeline_cfg.scoring,
    )

    scored_df["shap_drivers"] = shap_drivers_json
    scored_df["shap_driver_1_feature"] = d1_feat
    scored_df["shap_driver_1_magnitude"] = d1_mag
    scored_df["shap_driver_1_direction"] = d1_dir
    scored_df["shap_driver_2_feature"] = d2_feat
    scored_df["shap_driver_2_magnitude"] = d2_mag
    scored_df["shap_driver_2_direction"] = d2_dir
    scored_df["shap_driver_3_feature"] = d3_feat
    scored_df["shap_driver_3_magnitude"] = d3_mag
    scored_df["shap_driver_3_direction"] = d3_dir

    # Attach buyer name if available
    if buyers_df is not None and "buyer_name" in buyers_df.columns:
        buyer_map = dict(zip(buyers_df["buyer_id"], buyers_df["buyer_name"]))
        scored_df["buyer_name"] = scored_df["buyer_id"].map(buyer_map).fillna("Unknown Buyer")
    else:
        scored_df["buyer_name"] = "Unknown Buyer"

    # Generate plain-language auditor explanations driven by SHAP drivers & forensic flags
    logger.info("Generating SHAP-driven plain-language auditor rationales...")
    explanations = []
    for i in range(len(scored_df)):
        row = scored_df.iloc[i]
        drivers = json.loads(shap_drivers_json[i])
        explanations.append(generate_auditor_explanation(row, shap_drivers=drivers))
    scored_df["audit_explanation"] = explanations

    # Reorder columns for optimal readability
    primary_cols = [
        "tender_id",
        "ocid",
        "source_tender_id",
        "buyer_id",
        "buyer_name",
        "title",
        "category",
        "procurement_method",
        "fiscal_year",
        "clean_estimated_value",
        "num_tenderers_clean",
        "submission_window_days",
        "date_inversion_flag",
        "risk_score",
        "risk_band",
        "risk_level",
        "red_flags",
        "audit_explanation",
        "shap_drivers",
        "shap_driver_1_feature",
        "shap_driver_1_magnitude",
        "shap_driver_1_direction",
        "shap_driver_2_feature",
        "shap_driver_2_magnitude",
        "shap_driver_2_direction",
        "shap_driver_3_feature",
        "shap_driver_3_magnitude",
        "shap_driver_3_direction",
        "score_ml_component",
        "score_competition_component",
        "score_timing_component",
        "score_forensic_component",
    ]

    remaining_cols = [c for c in scored_df.columns if c not in primary_cols]
    final_df = scored_df[primary_cols + remaining_cols]

    # 6. Save Output
    pipeline_cfg.paths.scored_dir.mkdir(parents=True, exist_ok=True)
    pipeline_cfg.paths.outputs_dir.mkdir(parents=True, exist_ok=True)

    out_csv = pipeline_cfg.paths.scored_dir / "tenders_scored.csv"
    final_df.to_csv(out_csv, index=False)
    logger.info("[6/6] Scored tenders dataset saved to %s (%d rows)", out_csv, len(final_df))

    # 7. Generate Summary Audit Report
    report_path = pipeline_cfg.paths.outputs_dir / "ml_audit_report.md"
    generate_audit_report(final_df, str(report_path), elapsed_sec=time.time() - start_time)
    logger.info("Audit validation report written to %s", report_path)
    logger.info("=" * 70)
    logger.info("Pipeline finished successfully in %.2f seconds.", time.time() - start_time)
    logger.info("=" * 70)
    return final_df


def generate_audit_report(df: pd.DataFrame, report_path: str, elapsed_sec: float):
    total = len(df)
    band_counts = df["risk_band"].value_counts().to_dict()

    crit_count = band_counts.get("Critical", 0)
    high_count = band_counts.get("High", 0)
    med_count = band_counts.get("Medium", 0)
    low_count = band_counts.get("Low", 0)

    crit_val = df[df["risk_band"] == "Critical"]["clean_estimated_value"].sum()
    high_val = df[df["risk_band"] == "High"]["clean_estimated_value"].sum()
    med_val = df[df["risk_band"] == "Medium"]["clean_estimated_value"].sum()
    low_val = df[df["risk_band"] == "Low"]["clean_estimated_value"].sum()
    total_val = df["clean_estimated_value"].sum()

    top_tenders = df.sort_values(by="risk_score", ascending=False).head(10)

    buyer_risk = (
        df.groupby("buyer_name")
        .agg(
            total_tenders=("tender_id", "count"),
            high_critical_count=("risk_band", lambda s: (s.isin(["High", "Critical"])).sum()),
            avg_risk_score=("risk_score", "mean"),
            total_value=("clean_estimated_value", "sum"),
        )
        .reset_index()
    )
    buyer_risk["risk_ratio"] = (buyer_risk["high_critical_count"] / buyer_risk["total_tenders"]) * 100.0
    top_buyers = buyer_risk[buyer_risk["total_tenders"] >= 50].sort_values(by="risk_ratio", ascending=False).head(10)

    all_flags = []
    for f in df["red_flags"].dropna():
        if f != "NONE":
            all_flags.extend([item.strip() for item in f.split(";")])
    flag_series = pd.Series(all_flags).value_counts().head(10)

    lines = [
        "# AI Public Procurement Auditor — ML Pipeline Audit Report",
        "",
        f"**Generated:** {time.strftime('%Y-%m-%d %H:%M:%S')}  ",
        f"**Total Records Analyzed:** {total:,}  ",
        f"**Total Contract Volume Analyzed:** ₹{total_val:,.2f}  ",
        f"**Execution Runtime:** {elapsed_sec:.2f} seconds  ",
        "",
        "---",
        "",
        "## 1. Executive Summary & Risk Band Distribution",
        "",
        "| Risk Band | Score Range | Tender Count | % of Tenders | Total Value (INR) | % of Total Value |",
        "|---|---|---|---|---|---|",
        f"| **Critical** | 75.0 – 100.0 | {crit_count:,} | {crit_count / total * 100:.1f}% | ₹{crit_val:,.2f} | {crit_val / max(total_val, 1) * 100:.1f}% |",
        f"| **High** | 55.0 – 74.9 | {high_count:,} | {high_count / total * 100:.1f}% | ₹{high_val:,.2f} | {high_val / max(total_val, 1) * 100:.1f}% |",
        f"| **Medium** | 30.0 – 54.9 | {med_count:,} | {med_count / total * 100:.1f}% | ₹{med_val:,.2f} | {med_val / max(total_val, 1) * 100:.1f}% |",
        f"| **Low** | 0.0 – 29.9 | {low_count:,} | {low_count / total * 100:.1f}% | ₹{low_val:,.2f} | {low_val / max(total_val, 1) * 100:.1f}% |",
        "",
        "---",
        "",
        "## 2. Top Red Flag Indicators Detected",
        "",
        "| Red Flag Indicator | Occurrences | % of Total Tenders | Description |",
        "|---|---|---|---|",
    ]

    for flag_name, count in flag_series.items():
        lines.append(f"| `{flag_name}` | {count:,} | {count / total * 100:.1f}% | Unusual procurement pattern |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Top 10 Highest Risk Tenders Requiring Immediate Audit",
            "",
            "| Rank | Tender ID / OCID | Buyer Department | Estimated Value (INR) | Bidders | Window (Days) | Risk Score | Risk Band | Primary Risk Indicator |",
            "|---|---|---|---|---|---|---|---|---|",
        ]
    )

    for idx, (_, row) in enumerate(top_tenders.iterrows(), 1):
        window_str = (
            f"{row['submission_window_days']:.1f}" if pd.notna(row["submission_window_days"]) else "NULL (Inverted)"
        )
        lines.append(
            f"| {idx} | `{row['source_tender_id']}` | {row['buyer_name'][:30]} | ₹{row['clean_estimated_value']:,.0f} | {int(row['num_tenderers_clean'])} | {window_str} | **{row['risk_score']}** | `{row['risk_band']}` | {row['audit_explanation'][:100]}... |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 4. Top Procuring Entities with Highest Anomaly Rates (Min 50 Tenders)",
            "",
            "| Procuring Department | Total Tenders | High/Critical Count | Anomaly Rate (%) | Total Spend (INR) |",
            "|---|---|---|---|---|",
        ]
    )

    for _, row in top_buyers.iterrows():
        lines.append(
            f"| {row['buyer_name'][:40]} | {row['total_tenders']:,} | {row['high_critical_count']:,} | **{row['risk_ratio']:.1f}%** | ₹{row['total_value']:,.0f} |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 5. Model & Architecture Specifications",
            "",
            "- **Model Architecture**: Unsupervised Isolation Forest (`n_estimators=200`, `contamination=0.05`) with SHAP TreeExplainer feature attributions.",
            "- **Explainable AI**: Top 3 SHAP drivers (feature name, direction, magnitude) persisted per tender in `data/scored/tenders_scored.csv`.",
            "- **Model Artifacts**: Versioned under `models/` with configuration metadata descriptor.",
        ]
    )

    with open(report_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


if __name__ == "__main__":
    run_pipeline()
