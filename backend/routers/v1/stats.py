"""Router for portfolio analytics, KPIs, and risk distribution metrics."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from backend.core.auth import require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.schemas.stats import StatsOverviewResponse
from backend.services.stats_service import get_model_diagnostics, get_overview_stats

router = APIRouter(prefix="/stats", tags=["Stats"])


@router.get(
    "/overview",
    response_model=StatsOverviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Get portfolio overview KPIs and risk distributions",
    description="Retrieve high-level procurement KPIs, total volume, risk band distribution percentages, and fiscal year trends. Requires authenticated auditor role.",
)
def read_overview_stats(
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return get_overview_stats(db=db)


@router.get(
    "/model-diagnostics",
    status_code=status.HTTP_200_OK,
    summary="Get real model metadata, feature contributions, and implementation diagnostics",
)
def read_model_diagnostics(
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return get_model_diagnostics(db=db)
