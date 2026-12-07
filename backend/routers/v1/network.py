"""Network graph endpoints for vendor relationships and co-bidding cartels."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.core.auth import get_current_user, require_permission
from backend.core.rbac import CurrentUser, Permission, RoleEnum
from backend.db.session import get_db
from backend.schemas.network import NetworkGraphResponse
from backend.services.network_service import get_network_graph

router = APIRouter(prefix="/network", tags=["Network & Collusion Graph"])


@router.get("", response_model=NetworkGraphResponse)
def get_vendor_network(
    mode: str = Query("auto", pattern="^(auto|co_bid|co_award)$", description="Graph type"),
    min_weight: int = Query(1, ge=1, description="co_bid: minimum shared tenders per edge"),
    min_projects: int = Query(3, ge=2, le=50, description="co_award: minimum projects a vendor won in"),
    max_vendors: int = Query(60, ge=5, le=200, description="co_award: cap on vendors shown"),
    assam_only: bool = Query(False, description="co_award: only projects with 'Assam' in the name"),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_permission(Permission.TENDERS_READ)),
) -> NetworkGraphResponse:
    """Vendor relationship graph: co-bidding (needs bid rosters) or repeat winners across projects."""
    return get_network_graph(
        db=db,
        mode=mode,
        min_edge_weight=min_weight,
        min_projects=min_projects,
        max_vendors=max_vendors,
        assam_only=assam_only,
    )
