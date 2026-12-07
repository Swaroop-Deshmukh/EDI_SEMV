"""System-wide procurement statistics, KPI summaries, and historical risk trends."""

from sqlalchemy import case, func
from sqlalchemy.orm import Session

from backend.db.models import Tender, TenderScore
from backend.schemas.stats import (
    MonthlyTrendItem,
    OverviewKPIs,
    RiskBandCount,
    StatsOverviewResponse,
)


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
