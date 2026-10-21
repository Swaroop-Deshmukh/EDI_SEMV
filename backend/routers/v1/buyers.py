"""Router for procuring entities and aggregate portfolio risk profiles."""

from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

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
    description="Retrieve paginated procuring entities sorted by total tender volume, tender count, or mean risk score.",
)
def list_buyers(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    search: Optional[str] = Query(default=None, description="Fuzzy/prefix search on buyer name"),
    sort_by: str = Query(default="total_tenders", pattern="^(total_tenders|total_value|avg_risk_score|buyer_name)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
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
    description="Retrieve buyer details, total portfolio value, mean risk score, and breakdowns by risk band and stage.",
)
def read_buyer(
    buyer_id: UUID,
    db: Session = Depends(get_db),
):
    return get_buyer_by_id(db=db, buyer_id=buyer_id)
