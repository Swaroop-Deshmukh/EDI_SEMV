"""Buyer query and risk portfolio aggregation service."""

from typing import Dict, List, Optional
from uuid import UUID

from sqlalchemy import asc, case, desc, func, text
from sqlalchemy.orm import Session

from backend.core.errors import NotFoundError
from backend.db.models import Buyer, Tender, TenderScore
from backend.schemas.buyer import BuyerDetail, BuyerListItem, BuyerStats
from backend.schemas.common import PaginatedResponse


def get_buyers(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    sort_by: str = "total_tenders",
    sort_order: str = "desc",
) -> PaginatedResponse[BuyerListItem]:
    """Retrieve list of buyers enriched with aggregate portfolio risk metrics."""
    # Build aggregation query
    query = (
        db.query(
            Buyer.buyer_id,
            Buyer.buyer_name,
            Buyer.department_code,
            Buyer.country,
            func.count(Tender.tender_id).label("total_tenders"),
            func.coalesce(func.sum(Tender.estimated_value), 0.0).label("total_value"),
            func.coalesce(func.avg(TenderScore.risk_score), 0.0).label("avg_risk_score"),
            func.sum(case((TenderScore.risk_band.in_(["High", "Critical"]), 1), else_=0)).label("high_risk_tenders"),
            func.sum(case((TenderScore.risk_band == "Critical", 1), else_=0)).label("critical_risk_tenders"),
        )
        .outerjoin(Tender, Buyer.buyer_id == Tender.buyer_id)
        .outerjoin(TenderScore, Tender.tender_id == TenderScore.tender_id)
        .group_by(Buyer.buyer_id, Buyer.buyer_name, Buyer.department_code, Buyer.country)
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(Buyer.buyer_name.ilike(term))

    total = query.count()

    # Sorting
    sort_map = {
        "total_tenders": func.count(Tender.tender_id),
        "total_value": func.sum(Tender.estimated_value),
        "avg_risk_score": func.avg(TenderScore.risk_score),
        "buyer_name": Buyer.buyer_name,
    }
    col = sort_map.get(sort_by, func.count(Tender.tender_id))
    order_func = asc if sort_order.lower() == "asc" else desc

    query = query.order_by(order_func(col).nullslast())

    offset = (page - 1) * page_size
    rows = query.offset(offset).limit(page_size).all()

    items = []
    for r in rows:
        stats = BuyerStats(
            total_tenders=int(r[4]),
            total_estimated_value=float(r[5]),
            avg_risk_score=round(float(r[6]), 2),
            high_risk_tenders=int(r[7] or 0),
            critical_risk_tenders=int(r[8] or 0),
        )
        items.append(
            BuyerListItem(
                buyer_id=r[0],
                buyer_name=r[1],
                department_code=r[2],
                country=r[3],
                stats=stats,
            )
        )

    return PaginatedResponse.create(items=items, total=total, page=page, page_size=page_size)


def get_buyer_by_id(db: Session, buyer_id: UUID) -> BuyerDetail:
    """Retrieve detailed profile for a specific procuring entity with risk band distribution."""
    buyer = db.query(Buyer).filter(Buyer.buyer_id == buyer_id).first()
    if not buyer:
        raise NotFoundError(f"Buyer with ID '{buyer_id}' not found")

    # Aggregates
    agg = (
        db.query(
            func.count(Tender.tender_id).label("total_tenders"),
            func.coalesce(func.sum(Tender.estimated_value), 0.0).label("total_value"),
            func.coalesce(func.avg(TenderScore.risk_score), 0.0).label("avg_risk_score"),
            func.sum(case((TenderScore.risk_band.in_(["High", "Critical"]), 1), else_=0)).label("high_risk_tenders"),
            func.sum(case((TenderScore.risk_band == "Critical", 1), else_=0)).label("critical_risk_tenders"),
        )
        .outerjoin(TenderScore, Tender.tender_id == TenderScore.tender_id)
        .filter(Tender.buyer_id == buyer_id)
        .first()
    )

    stats = BuyerStats(
        total_tenders=int(agg[0]) if agg else 0,
        total_estimated_value=float(agg[1]) if agg else 0.0,
        avg_risk_score=round(float(agg[2]), 2) if agg else 0.0,
        high_risk_tenders=int(agg[3] or 0) if agg else 0,
        critical_risk_tenders=int(agg[4] or 0) if agg else 0,
    )

    # Risk band distribution
    band_rows = (
        db.query(TenderScore.risk_band, func.count(Tender.tender_id))
        .join(Tender, TenderScore.tender_id == Tender.tender_id)
        .filter(Tender.buyer_id == buyer_id)
        .group_by(TenderScore.risk_band)
        .all()
    )
    risk_distribution = {b[0]: int(b[1]) for b in band_rows if b[0]}

    # Stage distribution
    stage_rows = (
        db.query(Tender.stage, func.count(Tender.tender_id))
        .filter(Tender.buyer_id == buyer_id)
        .group_by(Tender.stage)
        .all()
    )
    stage_distribution = {s[0]: int(s[1]) for s in stage_rows if s[0]}

    return BuyerDetail(
        buyer_id=buyer.buyer_id,
        buyer_name=buyer.buyer_name,
        department_code=buyer.department_code,
        country=buyer.country,
        stats=stats,
        risk_distribution=risk_distribution,
        stage_distribution=stage_distribution,
    )
