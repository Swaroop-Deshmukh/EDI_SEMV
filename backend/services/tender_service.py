"""Tender query service with multi-dimensional filtering, full-text search, and pagination."""

from datetime import datetime
from typing import Optional, Tuple
from uuid import UUID

from sqlalchemy import asc, desc, func, text
from sqlalchemy.orm import Session, joinedload

from backend.core.errors import NotFoundError
from backend.db.models import Buyer, Investigation, Item, ScoreDriver, Tender, TenderMilestone, TenderScore
from backend.schemas.common import PaginatedResponse
from backend.schemas.tender import (
    ItemSchema,
    MilestoneSchema,
    ScoreDriverSchema,
    TenderDetail,
    TenderListItem,
    TenderScoreSchema,
)


def get_tenders(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    buyer: Optional[str] = None,
    buyer_id: Optional[UUID] = None,
    category: Optional[str] = None,
    risk_band: Optional[str] = None,
    stage: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    min_value: Optional[float] = None,
    max_value: Optional[float] = None,
    search: Optional[str] = None,
    sort_by: str = "risk_score",
    sort_order: str = "desc",
) -> PaginatedResponse[TenderListItem]:
    """Retrieve filtered, sorted, and paginated list of tenders."""
    query = (
        db.query(
            Tender.tender_id,
            Tender.ocid,
            Tender.source_tender_id,
            Tender.title,
            Tender.buyer_id,
            Buyer.buyer_name,
            Tender.stage,
            Tender.category,
            Tender.procurement_method,
            Tender.estimated_value,
            Tender.number_of_tenderers,
            Tender.date_published,
            TenderScore.risk_score,
            TenderScore.risk_band,
            TenderScore.red_flags,
        )
        .join(Buyer, Tender.buyer_id == Buyer.buyer_id)
        .outerjoin(TenderScore, Tender.tender_id == TenderScore.tender_id)
    )

    # 1. Filters
    if buyer_id:
        query = query.filter(Tender.buyer_id == buyer_id)
    elif buyer:
        query = query.filter(Buyer.buyer_name.ilike(f"%{buyer}%"))

    if category:
        query = query.filter(Tender.category == category)

    if risk_band:
        query = query.filter(TenderScore.risk_band == risk_band)

    if stage:
        query = query.filter(Tender.stage == stage)

    if date_from:
        query = query.filter(Tender.date_published >= date_from)

    if date_to:
        query = query.filter(Tender.date_published <= date_to)

    if min_value is not None:
        query = query.filter(Tender.estimated_value >= min_value)

    if max_value is not None:
        query = query.filter(Tender.estimated_value <= max_value)

    # Full-text search (tsvector + plainto_tsquery using GIN index, and OCID matching)
    if search and search.strip():
        clean_search = search.strip()
        fts_clause = text(
            "(to_tsvector('english', coalesce(tenders.title, '') || ' ' || coalesce(tenders.description, '')) "
            "@@ plainto_tsquery('english', :search_term) OR tenders.ocid ILIKE :ocid_term)"
        )
        query = query.filter(fts_clause.bindparams(search_term=clean_search, ocid_term=f"%{clean_search}%"))

    # Count total matching rows
    total = query.count()

    # 2. Sorting
    sort_column_map = {
        "risk_score": TenderScore.risk_score,
        "date_published": Tender.date_published,
        "estimated_value": Tender.estimated_value,
        "title": Tender.title,
    }
    col = sort_column_map.get(sort_by, TenderScore.risk_score)
    order_func = asc if sort_order.lower() == "asc" else desc

    # Apply ordering (with nulls last)
    query = query.order_by(order_func(col).nullslast())

    # 3. Pagination
    offset = (page - 1) * page_size
    rows = query.offset(offset).limit(page_size).all()

    items = []
    for r in rows:
        items.append(
            TenderListItem(
                tender_id=r[0],
                ocid=r[1],
                source_tender_id=r[2],
                title=r[3],
                buyer_id=r[4],
                buyer_name=r[5],
                stage=r[6],
                category=r[7],
                procurement_method=r[8],
                estimated_value=float(r[9]) if r[9] is not None else None,
                number_of_tenderers=r[10],
                date_published=r[11],
                risk_score=float(r[12]) if r[12] is not None else None,
                risk_band=r[13],
                red_flags=r[14],
            )
        )

    return PaginatedResponse.create(items=items, total=total, page=page, page_size=page_size)


def get_tender_by_id(db: Session, tender_id: UUID) -> TenderDetail:
    """Retrieve comprehensive tender detail by UUID including items, milestones, scores, and drivers."""
    tender = (
        db.query(Tender)
        .options(
            joinedload(Tender.buyer),
            joinedload(Tender.score),
            joinedload(Tender.drivers),
            joinedload(Tender.items),
            joinedload(Tender.milestones),
            joinedload(Tender.awards),
            joinedload(Tender.bids),
        )
        .filter(Tender.tender_id == tender_id)
        .first()
    )

    if not tender:
        raise NotFoundError(f"Tender with ID '{tender_id}' not found")

    score_schema = None
    if tender.score:
        score_schema = TenderScoreSchema(
            score_id=tender.score.score_id,
            risk_score=float(tender.score.risk_score),
            risk_band=tender.score.risk_band,
            model_version=tender.score.model_version,
            scored_at=tender.score.scored_at,
            score_ml_component=float(tender.score.score_ml_component)
            if tender.score.score_ml_component is not None
            else None,
            score_competition_component=float(tender.score.score_competition_component)
            if tender.score.score_competition_component is not None
            else None,
            score_timing_component=float(tender.score.score_timing_component)
            if tender.score.score_timing_component is not None
            else None,
            score_forensic_component=float(tender.score.score_forensic_component)
            if tender.score.score_forensic_component is not None
            else None,
            red_flags=tender.score.red_flags,
            audit_explanation=tender.score.audit_explanation,
        )

    drivers_schema = [
        ScoreDriverSchema(
            driver_id=d.driver_id,
            feature=d.feature,
            direction=d.direction,
            magnitude=float(d.magnitude),
            rank=d.rank,
            feature_name=d.feature_name,
        )
        for d in sorted(tender.drivers, key=lambda x: x.rank)
    ]

    items_schema = [
        ItemSchema(
            item_id=it.item_id,
            description=it.description,
            category=it.category,
            unit_price=float(it.unit_price) if it.unit_price is not None else None,
            quantity=float(it.quantity) if it.quantity is not None else None,
        )
        for it in tender.items
    ]

    milestones_schema = [
        MilestoneSchema(
            milestone_id=m.milestone_id,
            code=m.code,
            type=m.type,
            title=m.title,
            due_date=m.due_date,
        )
        for m in tender.milestones
    ]

    active_inv = (
        db.query(Investigation.investigation_id)
        .filter(Investigation.tender_id == tender_id)
        .order_by(Investigation.created_at.desc())
        .first()
    )
    active_case_id = active_inv[0] if active_inv else None

    peer_percentile = None
    if tender.score and tender.score.risk_score is not None:
        total_peers = (
            db.query(func.count(Tender.tender_id))
            .join(TenderScore, Tender.tender_id == TenderScore.tender_id)
            .filter(Tender.category == tender.category)
            .scalar()
            or 0
        )
        lower_peers = (
            db.query(func.count(Tender.tender_id))
            .join(TenderScore, Tender.tender_id == TenderScore.tender_id)
            .filter(Tender.category == tender.category, TenderScore.risk_score < tender.score.risk_score)
            .scalar()
            or 0
        )
        if total_peers > 0:
            peer_percentile = round((lower_peers / total_peers) * 100.0, 1)

    from backend.services.risk_checks_service import compute_tender_risk_checks

    risk_checks = compute_tender_risk_checks(
        db=db,
        tender=tender,
        score=tender.score,
        drivers=list(tender.drivers or []),
        items=list(tender.items or []),
    )

    return TenderDetail(
        tender_id=tender.tender_id,
        ocid=tender.ocid,
        source_tender_id=tender.source_tender_id,
        title=tender.title,
        description=tender.description,
        buyer_id=tender.buyer_id,
        buyer_name=tender.buyer.buyer_name if tender.buyer else None,
        stage=tender.stage,
        category=tender.category,
        procurement_method=tender.procurement_method,
        contract_type=tender.contract_type,
        fiscal_year=tender.fiscal_year,
        payment_mode=tender.payment_mode,
        external_reference=tender.external_reference,
        estimated_value=float(tender.estimated_value) if tender.estimated_value is not None else None,
        number_of_tenderers=tender.number_of_tenderers,
        duration_days=tender.duration_days,
        allow_two_stage=tender.allow_two_stage,
        allow_preferential=tender.allow_preferential,
        multi_currency=tender.multi_currency,
        date_published=tender.date_published,
        bid_opening_date=tender.bid_opening_date,
        submission_method=tender.submission_method,
        source_file=tender.source_file,
        created_at=tender.created_at,
        risk_score=float(tender.score.risk_score) if tender.score else None,
        risk_band=tender.score.risk_band if tender.score else None,
        red_flags=tender.score.red_flags if tender.score else None,
        score=score_schema,
        drivers=drivers_schema,
        items=items_schema,
        milestones=milestones_schema,
        risk_checks=risk_checks,
        peer_percentile=peer_percentile,
        active_case_id=active_case_id,
    )
