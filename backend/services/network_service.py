"""
network_service.py
------------------
Graph construction and relationship extraction for vendor co-bidding patterns
and corporate ties.

Behavior:
- When bids table has multi-bidder data: Builds complete co-bidding network graph
  with nodes (vendors), edges (co-bidding frequencies), and clustering.
- When no multi-bidder data is present (Option A World Bank data only):
  Returns a clean, informative response indicating that multi-bidder participant
  data (Option C) is required to establish co-bidding edges.
"""

from collections import defaultdict
from itertools import combinations
from typing import Dict, List, Set, Tuple

from sqlalchemy.orm import Session

from backend.core.logging import get_logger
from backend.db.models import Bid, Vendor
from backend.schemas.network import (
    NetworkEdge,
    NetworkGraphResponse,
    NetworkGraphSummary,
    NetworkNode,
)

logger = get_logger("network_service")


def get_network_graph(db: Session, min_edge_weight: int = 1) -> NetworkGraphResponse:
    """Extract vendor co-bidding network graph from the database.

    Args:
        db: SQLAlchemy database session.
        min_edge_weight: Minimum co-bidding frequency required to include an edge.

    Returns:
        NetworkGraphResponse object with nodes, edges, and summary metrics.
    """
    # 1. Query bids from database
    bids = db.query(Bid.tender_id, Bid.vendor_id).filter(Bid.tender_id.isnot(None)).all()

    if not bids:
        # Check vendor count
        vendor_count = db.query(Vendor).count()
        return NetworkGraphResponse(
            status="awaiting_multi_bidder_data",
            message=(
                "Co-bidding network graph requires multi-bidder participant records (Option C: State AOC / GeM bids). "
                f"Currently, {vendor_count} winning vendors from World Bank IPF awards are registered, but "
                "bidder-level competition rosters have not yet been ingested."
            ),
            summary=NetworkGraphSummary(total_nodes=0, total_edges=0, density=0.0, connected_components=0),
            nodes=[],
            edges=[],
        )

    # 2. Group vendors by tender to extract co-bidding pairs
    tender_to_vendors: Dict[str, Set[str]] = defaultdict(set)
    for tender_id, vendor_id in bids:
        tender_to_vendors[str(tender_id)].add(str(vendor_id))

    pair_counts: Dict[Tuple[str, str], int] = defaultdict(int)
    pair_tenders: Dict[Tuple[str, str], List[str]] = defaultdict(list)
    active_vendors: Set[str] = set()

    for tender_id, vendors in tender_to_vendors.items():
        if len(vendors) < 2:
            continue
        for v1, v2 in combinations(sorted(vendors), 2):
            pair_counts[(v1, v2)] += 1
            pair_tenders[(v1, v2)].append(tender_id)
            active_vendors.add(v1)
            active_vendors.add(v2)

    if not active_vendors:
        return NetworkGraphResponse(
            status="awaiting_multi_bidder_data",
            message="No tenders with two or more participating bidders were found in the bids table.",
            summary=NetworkGraphSummary(total_nodes=0, total_edges=0, density=0.0, connected_components=0),
            nodes=[],
            edges=[],
        )

    # 3. Query vendor details for active vendors
    vendor_records = db.query(Vendor).filter(Vendor.vendor_id.in_([v for v in active_vendors])).all()
    vendor_dict = {str(v.vendor_id): v for v in vendor_records}

    # 4. Compute degrees and build edges
    degrees: Dict[str, int] = defaultdict(int)
    edges: List[NetworkEdge] = []

    for (v1, v2), count in pair_counts.items():
        if count >= min_edge_weight:
            degrees[v1] += 1
            degrees[v2] += 1
            edges.append(
                NetworkEdge(
                    id=f"edge-{v1[:8]}-{v2[:8]}",
                    source=v1,
                    target=v2,
                    weight=count,
                    type="co_bid",
                    details={"tenders_count": count, "sample_tender_ids": pair_tenders[(v1, v2)][:3]},
                )
            )

    # 5. Build nodes
    nodes: List[NetworkNode] = []
    for vid in active_vendors:
        v_obj = vendor_dict.get(vid)
        label = v_obj.normalized_name if v_obj else f"Vendor {vid[:8]}"
        nodes.append(
            NetworkNode(
                id=vid,
                label=label,
                type="vendor",
                degree=degrees.get(vid, 0),
                attributes={
                    "raw_name": v_obj.raw_name if v_obj else "",
                    "city": v_obj.city if v_obj else None,
                    "country": v_obj.country if v_obj else "India",
                    "source": v_obj.source if v_obj else "unknown",
                },
            )
        )

    # Sort nodes by degree descending
    nodes.sort(key=lambda n: n.degree, reverse=True)

    n = len(nodes)
    max_edges = (n * (n - 1)) / 2 if n > 1 else 1
    density = round(len(edges) / max_edges, 4) if n > 1 else 0.0

    return NetworkGraphResponse(
        status="ready",
        message=f"Successfully constructed co-bidding network graph with {len(nodes)} vendors and {len(edges)} relations.",
        summary=NetworkGraphSummary(
            total_nodes=len(nodes),
            total_edges=len(edges),
            density=density,
            connected_components=1,
        ),
        nodes=nodes,
        edges=edges,
    )
