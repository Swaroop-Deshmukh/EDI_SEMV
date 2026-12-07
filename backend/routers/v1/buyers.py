"""Router for procuring entities and aggregate portfolio risk profiles."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.core.auth import get_current_user, require_role
from backend.core.masking import apply_role_masking
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.schemas.buyer import BuyerDetail, BuyerListItem
from backend.schemas.common import PaginatedResponse
from backend.services.buyer_service import get_buyer_by_id, get_buyers

router = APIRouter(prefix="/buyers", tags=["Buyers"])


@router.get(
    "",
    response_model=PaginatedResponse[BuyerListItem],
    status_code=status.HTTP_200_OK,
    summary="List procuring entities with aggregate risk statistics",
    description="Retrieve paginated procuring entities sorted by total tender volume, tender count, or mean risk score. Requires authenticated auditor role.",
)
def list_buyers(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    search: Optional[str] = Query(default=None, description="Fuzzy/prefix search on buyer name"),
    sort_by: str = Query(default="total_tenders", pattern="^(total_tenders|total_value|avg_risk_score|buyer_name)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return get_buyers(
        db=db,
        page=page,
        page_size=page_size,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get(
    "/{buyer_id}",
    response_model=BuyerDetail,
    status_code=status.HTTP_200_OK,
    summary="Get procuring entity profile and risk distribution",
    description="Retrieve buyer details, total portfolio value, mean risk score, and breakdowns by risk band and stage. Applies PII masking by role.",
)
def read_buyer(
    buyer_id: UUID,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    buyer = get_buyer_by_id(db=db, buyer_id=buyer_id)
    # Apply role masking to contact email/phone
    masked_data = apply_role_masking(buyer.model_dump(), current_user.role)
    return BuyerDetail.model_validate(masked_data)
