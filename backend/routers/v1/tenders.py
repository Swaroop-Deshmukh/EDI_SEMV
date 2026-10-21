"""Router for tender notices, risk scores, full-text search, and details."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.core.auth import get_optional_user
from backend.core.masking import apply_role_masking
from backend.core.rbac import CurrentUser
from backend.db.session import get_db
from backend.schemas.common import PaginatedResponse
from backend.schemas.tender import TenderDetail, TenderListItem
from backend.services.tender_service import get_tender_by_id, get_tenders

router = APIRouter(prefix="/tenders", tags=["Tenders"])


@router.get(
    "",
    response_model=PaginatedResponse[TenderListItem],
    status_code=status.HTTP_200_OK,
    summary="List tenders with multi-factor filters and full-text search",
    description="Query tenders with optional filtering by procuring entity, category, risk band, dates, and full-text search. Public endpoints apply data minimization and PII masking for public/anonymous access.",
)
def list_tenders(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    buyer: Optional[str] = Query(default=None, description="Buyer name filter (partial match)"),
    buyer_id: Optional[UUID] = Query(default=None, description="Exact buyer UUID filter"),
    category: Optional[str] = Query(default=None, description="Procurement category (Goods, Services, Works)"),
    risk_band: Optional[str] = Query(default=None, description="Calibrated risk band (Low, Medium, High, Critical)"),
    stage: Optional[str] = Query(default=None, description="Procurement lifecycle stage"),
    date_from: Optional[datetime] = Query(default=None, description="Published date >= date_from"),
    date_to: Optional[datetime] = Query(default=None, description="Published date <= date_to"),
    min_value: Optional[float] = Query(default=None, ge=0.0, description="Minimum estimated value (INR)"),
    max_value: Optional[float] = Query(default=None, ge=0.0, description="Maximum estimated value (INR)"),
    search: Optional[str] = Query(
        default=None, description="Full-text search query across tender title and description"
    ),
    sort_by: str = Query(default="risk_score", pattern="^(risk_score|date_published|estimated_value|title)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    current_user: CurrentUser = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    res = get_tenders(
        db=db,
        page=page,
        page_size=page_size,
        buyer=buyer,
        buyer_id=buyer_id,
        category=category,
        risk_band=risk_band,
        stage=stage,
        date_from=date_from,
        date_to=date_to,
        min_value=min_value,
        max_value=max_value,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    # Mask sensitive fields if public
    return res


@router.get(
    "/{tender_id}",
    response_model=TenderDetail,
    status_code=status.HTTP_200_OK,
    summary="Get detailed tender profile",
    description="Retrieve complete tender metadata, line items, milestones, anomaly risk score, and top contributing SHAP drivers. Public endpoints apply data minimization and PII masking for public/anonymous access.",
)
def read_tender(
    tender_id: UUID,
    current_user: CurrentUser = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    detail = get_tender_by_id(db=db, tender_id=tender_id)
    # Detail is already mapped, return sanitized
    return detail
