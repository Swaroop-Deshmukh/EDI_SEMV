"""Vendor registry queries: suppliers aggregated from contract awards."""

from typing import Optional
from uuid import UUID

from sqlalchemy import asc, desc, func
from sqlalchemy.orm import Session

from backend.core.errors import NotFoundError
from backend.db.models import Award, Tender, Vendor
from backend.schemas.common import PaginatedResponse
from backend.schemas.vendor import VendorAward, VendorDetail, VendorListItem, VendorStats

MAX_AWARDS_IN_DETAIL = 100

_total_awards = func.count(Award.award_id)
_total_value = func.coalesce(func.sum(Award.award_amount_inr), 0)
_linked = func.count(Award.tender_id)

SORT_COLUMNS = {
    "total_awards": _total_awards,
    "total_value": _total_value,
    "last_award_date": func.max(Award.award_date),
    "vendor_name": Vendor.normalized_name,
}


def _stats(row) -> VendorStats:
    return VendorStats(
        total_awards=int(row.total_awards or 0),
        total_award_value_inr=float(row.total_value or 0),
        linked_tenders=int(row.linked or 0),
        first_award_date=row.first_date,
        last_award_date=row.last_date,
    )


def _aggregate_query(db: Session):
    return (
        db.query(
            Vendor.vendor_id,
            Vendor.normalized_name,
            Vendor.raw_name,
            Vendor.country,
            Vendor.city,
            Vendor.source,
            Vendor.match_confidence,
            _total_awards.label("total_awards"),
            _total_value.label("total_value"),
            _linked.label("linked"),
            func.min(Award.award_date).label("first_date"),
            func.max(Award.award_date).label("last_date"),
        )
        .outerjoin(Award, Award.vendor_id == Vendor.vendor_id)
        .group_by(Vendor.vendor_id)
    )


def get_vendors(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    country: Optional[str] = None,
    sort_by: str = "total_value",
    sort_order: str = "desc",
) -> PaginatedResponse[VendorListItem]:
    """List vendors with award counts and values."""
    base = db.query(Vendor)
    if search and search.strip():
        term = f"%{search.strip()}%"
        base = base.filter(Vendor.normalized_name.ilike(term) | Vendor.raw_name.ilike(term))
    if country and country.strip():
        base = base.filter(Vendor.country.ilike(country.strip()))
    total = base.count()

    query = _aggregate_query(db)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(Vendor.normalized_name.ilike(term) | Vendor.raw_name.ilike(term))
    if country and country.strip():
        query = query.filter(Vendor.country.ilike(country.strip()))

    order = asc if sort_order.lower() == "asc" else desc
    query = query.order_by(order(SORT_COLUMNS.get(sort_by, _total_value)).nullslast(), Vendor.vendor_id)
    rows = query.offset((page - 1) * page_size).limit(page_size).all()

    items = [
        VendorListItem(
            vendor_id=r.vendor_id,
            vendor_name=r.normalized_name,
            raw_name=r.raw_name,
            country=r.country,
            city=r.city,
            source=r.source,
            match_confidence=float(r.match_confidence or 0),
            stats=_stats(r),
        )
        for r in rows
    ]
    return PaginatedResponse.create(items=items, total=total, page=page, page_size=page_size)


def get_vendor_by_id(db: Session, vendor_id: UUID) -> VendorDetail:
    """Vendor profile with aggregate statistics and its most recent awards."""
    row = _aggregate_query(db).filter(Vendor.vendor_id == vendor_id).first()
    if row is None:
        raise NotFoundError(f"Vendor with ID '{vendor_id}' not found")
    vendor = db.query(Vendor).filter(Vendor.vendor_id == vendor_id).one()

    award_rows = (
        db.query(Award, Tender.title)
        .outerjoin(Tender, Tender.tender_id == Award.tender_id)
        .filter(Award.vendor_id == vendor_id)
        .order_by(Award.award_date.desc().nullslast(), Award.award_id)
        .limit(MAX_AWARDS_IN_DETAIL + 1)
        .all()
    )
    awards = [
        VendorAward(
            award_id=a.award_id,
            award_reference=a.award_reference,
            contract_description=a.contract_description,
            award_date=a.award_date,
            award_amount=float(a.award_amount or 0),
            currency=a.currency,
            award_amount_inr=float(a.award_amount_inr) if a.award_amount_inr is not None else None,
            tender_id=a.tender_id,
            tender_title=title,
            match_type=a.match_type,
            match_score=a.match_score,
        )
        for a, title in award_rows[:MAX_AWARDS_IN_DETAIL]
    ]

    return VendorDetail(
        vendor_id=row.vendor_id,
        vendor_name=row.normalized_name,
        raw_name=row.raw_name,
        country=row.country,
        city=row.city,
        source=row.source,
        match_confidence=float(row.match_confidence or 0),
        stats=_stats(row),
        tax_id=vendor.tax_id,
        address=vendor.address,
        awards=awards,
        awards_truncated=len(award_rows) > MAX_AWARDS_IN_DETAIL,
    )
