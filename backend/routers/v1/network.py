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
    min_weight: int = Query(1, ge=1, description="Minimum co-bidding link frequency to include edge"),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_permission(Permission.TENDERS_READ)),
) -> NetworkGraphResponse:
    """Retrieve the vendor co-bidding network graph.

    - Returns structured nodes and edges when multi-bidder data is present.
    - Returns an empty state descriptor when only single-contract award data (Option A) is available.
    """
    return get_network_graph(db=db, min_edge_weight=min_weight)
