"""System-wide procurement statistics, KPI summaries, historical risk trends, and model diagnostics."""

import csv
import json
from pathlib import Path
from typing import Any, Dict, List

from sqlalchemy import Text, case, cast, func
from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.db.models import AuditorLabel, Award, Bid, PipelineRun, ScoreDriver, Tender, TenderScore, Vendor
from backend.schemas.stats import (
    MonthlyTrendItem,
    OverviewKPIs,
    RiskBandCount,
    StatsOverviewResponse,
)
from backend.services.document_service import get_ocr_benchmark_samples


def get_overview_stats(db: Session) -> StatsOverviewResponse:
    """Compute overall portfolio KPIs, calibrated risk distributions, and fiscal year trends."""
    # 1. KPIs
    kpi_query = db.query(
        func.count(Tender.tender_id).label("total_tenders"),
        func.coalesce(func.sum(Tender.estimated_value), 0.0).label("total_volume"),
        func.coalesce(func.avg(TenderScore.risk_score), 0.0).label("avg_risk_score"),
        func.sum(case((TenderScore.risk_band != "Low", 1), else_=0)).label("flagged_count"),
        func.sum(case((TenderScore.risk_band == "High", 1), else_=0)).label("high_count"),
        func.sum(case((TenderScore.risk_band == "Critical", 1), else_=0)).label("critical_count"),
    ).outerjoin(TenderScore, Tender.tender_id == TenderScore.tender_id)

    res = kpi_query.first()
    total_tenders = int(res[0]) if res and res[0] else 0
    total_volume = float(res[1]) if res and res[1] else 0.0
    avg_score = round(float(res[2]), 2) if res and res[2] else 0.0
    flagged = int(res[3] or 0)
    high_count = int(res[4] or 0)
    crit_count = int(res[5] or 0)

    kpis = OverviewKPIs(
        total_tenders=total_tenders,
        total_volume_inr=total_volume,
        total_estimated_value=total_volume,
        flagged_tenders_count=flagged,
        high_risk_count=high_count,
        critical_risk_count=crit_count,
        avg_risk_score=avg_score,
    )

    # 2. Risk Band Distribution
    dist_rows = db.query(TenderScore.risk_band, func.count(TenderScore.score_id)).group_by(TenderScore.risk_band).all()
    dist_dict = {b[0]: int(b[1]) for b in dist_rows if b[0]}

    ordered_bands = ["Low", "Medium", "High", "Critical"]
    risk_distribution = []
    for b in ordered_bands:
        count = dist_dict.get(b, 0)
        pct = round((count / total_tenders) * 100.0, 2) if total_tenders > 0 else 0.0
        risk_distribution.append(RiskBandCount(band=b, count=count, percentage=pct))

    # 3. Fiscal Year Trends
    trend_rows = (
        db.query(
            Tender.fiscal_year,
            func.count(Tender.tender_id),
            func.coalesce(func.sum(Tender.estimated_value), 0.0),
            func.coalesce(func.avg(TenderScore.risk_score), 0.0),
        )
        .outerjoin(TenderScore, Tender.tender_id == TenderScore.tender_id)
        .filter(Tender.fiscal_year.isnot(None))
        .group_by(Tender.fiscal_year)
        .order_by(Tender.fiscal_year.asc())
        .all()
    )

    trends = [
        MonthlyTrendItem(
            period=t[0],
            month=t[0],
            tender_count=int(t[1]),
            total_value_inr=float(t[2]),
            total_value=float(t[2]),
            mean_risk_score=round(float(t[3]), 2),
            avg_risk_score=round(float(t[3]), 2),
        )
        for t in trend_rows
    ]

    return StatsOverviewResponse(kpis=kpis, risk_distribution=risk_distribution, trends=trends)


def get_model_diagnostics(db: Session) -> Dict[str, Any]:
    """Return real model metadata, feature contributions, label counts, and implementation benchmarks."""
    meta: Dict[str, Any] = {}
    meta_path = Path(settings.MODEL_META_PATH)
    if meta_path.exists():
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
        except Exception:
            meta = {}

    # Aggregate top feature contributions actually stored in score_drivers
    driver_rows = (
        db.query(
            ScoreDriver.feature,
            func.max(ScoreDriver.feature_name).label("feature_name"),
            func.count(ScoreDriver.driver_id).label("appearances"),
            func.avg(ScoreDriver.magnitude).label("mean_magnitude"),
            func.sum(case((cast(ScoreDriver.direction, Text).ilike("%increase%"), 1), else_=0)).label("risk_increasing"),
        )
        .group_by(ScoreDriver.feature)
        .order_by(func.count(ScoreDriver.driver_id).desc())
        .limit(12)
        .all()
    )
    feature_contributions = [
        {
            "feature": r.feature,
            "feature_name": r.feature_name or r.feature,
            "appearances": int(r.appearances or 0),
            "mean_magnitude": round(float(r.mean_magnitude), 4) if r.mean_magnitude is not None else 0.0,
            "risk_increasing_count": int(r.risk_increasing or 0),
        }
        for r in driver_rows
    ]

    # Ground-truth labels & retraining readiness
    trainable_labels = (
        db.query(func.count(AuditorLabel.label_id))
        .filter(AuditorLabel.disposition.in_(["Confirmed Issue", "False Positive"]))
        .scalar()
        or 0
    )
    total_labels = db.query(func.count(AuditorLabel.label_id)).scalar() or 0
    known_cases_count = 0
    known_cases_path = Path("data/labels/known_cases.csv")
    if known_cases_path.exists():
        try:
            with open(known_cases_path, "r", encoding="utf-8", newline="") as f:
                known_cases_count = max(0, sum(1 for _ in csv.reader(f)) - 1)
        except Exception:
            known_cases_count = 0

    # Database entity coverage
    tenders_count = db.query(func.count(Tender.tender_id)).scalar() or 0
    scored_count = db.query(func.count(TenderScore.score_id)).scalar() or 0
    vendors_count = db.query(func.count(Vendor.vendor_id)).scalar() or 0
    awards_count = db.query(func.count(Award.award_id)).scalar() or 0
    linked_awards_count = db.query(func.count(Award.award_id)).filter(Award.tender_id.isnot(None)).scalar() or 0
    bids_count = db.query(func.count(Bid.bid_id)).scalar() or 0

    latest_run = db.query(PipelineRun).order_by(PipelineRun.started_at.desc()).first()
    ocr_info = get_ocr_benchmark_samples(limit=5)

    return {
        "model": {
            "model_type": meta.get("model_type", "IsolationForest"),
            "canonical_filename": meta.get("canonical_filename", "isolation_forest.joblib"),
            "training_timestamp": meta.get("training_timestamp"),
            "training_rows": meta.get("training_rows"),
            "model_feature_count": meta.get("feature_count", len(meta.get("feature_names", []))),
            "engineered_feature_count": 24,
            "feature_names": meta.get("feature_names", []),
            "model_parameters": meta.get("model_parameters", {}),
            "score_distribution": meta.get("score_distribution", {}),
            "scoring_weights": {
                "model_isolation_forest": 0.35,
                "competition_rules": 0.25,
                "timing_rules": 0.20,
                "forensic_benford_splitting": 0.20,
            },
        },
        "evaluation": {
            "supervised_metrics_status": "computable" if trainable_labels >= 200 else "not_computable_yet",
            "reason": (
                f"Ready for supervised evaluation ({trainable_labels} trainable auditor labels)."
                if trainable_labels >= 200
                else f"Not computable yet: {trainable_labels}/200 verified auditor labels recorded; {known_cases_count} rows in known_cases.csv. Accuracy/ROC-AUC are intentionally omitted rather than fabricated."
            ),
            "total_auditor_labels": int(total_labels),
            "trainable_auditor_labels": int(trainable_labels),
            "retrain_minimum_labels": 200,
            "known_cases_csv_rows": known_cases_count,
            "stability_reference": "Rank correlation and weight sensitivity evaluated via src/ml/evaluate.py (unsupervised baseline).",
        },
        "data_coverage": {
            "tenders": int(tenders_count),
            "scored_tenders": int(scored_count),
            "vendors": int(vendors_count),
            "awards": int(awards_count),
            "linked_awards": int(linked_awards_count),
            "bids": int(bids_count),
            "latest_pipeline_run": {
                "run_id": str(latest_run.run_id),
                "status": latest_run.status,
                "trigger_type": latest_run.trigger_type,
                "duration_seconds": latest_run.duration_seconds,
                "anomalies_detected": latest_run.anomalies_detected,
                "started_at": latest_run.started_at.isoformat() if latest_run.started_at else None,
            }
            if latest_run
            else None,
        },
        "feature_contributions": feature_contributions,
        "ocr_benchmark": ocr_info["eval_summary"],
        "implementation_audit": {
            "isolation_forest_active": True,
            "shap_tree_explainer_active": True,
            "benford_and_splitting_active": True,
            "retrain_challenger_model": "HistGradientBoostingClassifier (scikit-learn)",
            "xgboost_implemented": False,
            "neo4j_implemented": False,
            "graph_backend": "PostgreSQL SQLAlchemy bipartite/co-bid queries + SVG viewer",
            "ocr_tesseract_available": ocr_info["tesseract_available"],
        },
    }
