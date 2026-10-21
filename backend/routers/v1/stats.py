"""Router for portfolio analytics, KPIs, and risk distribution metrics."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from backend.db.session import get_db
from backend.schemas.stats import StatsOverviewResponse
from backend.services.stats_service import get_overview_stats

router = APIRouter(prefix="/stats", tags=["Stats"])


@router.get(
    "/overview",
    response_model=StatsOverviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Get portfolio overview KPIs and risk distributions",
    description="Retrieve high-level procurement KPIs, total volume, risk band distribution percentages, and fiscal year trends.",
)
def read_overview_stats(db: Session = Depends(get_db)):
    return get_overview_stats(db=db)
