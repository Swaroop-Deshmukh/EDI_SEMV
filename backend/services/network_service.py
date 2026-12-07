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

from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.core.logging import get_logger
from backend.db.models import Award, Bid, Vendor
from backend.schemas.network import (
    NetworkEdge,
    NetworkGraphResponse,
    NetworkGraphSummary,
    NetworkNode,
)

logger = get_logger("network_service")


def _co_bid_graph(db: Session, min_edge_weight: int = 1) -> NetworkGraphResponse:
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


def _count_components(node_ids: List[str], edges: List[NetworkEdge]) -> int:
    parent = {n: n for n in node_ids}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for e in edges:
        a, b = find(e.source), find(e.target)
        if a != b:
            parent[a] = b
    return len({find(n) for n in node_ids})


# World Bank award records name anonymised individual hires with a placeholder instead of
# a supplier. Such a "vendor" aggregates unrelated people, so it is no concentration signal.
PLACEHOLDER_VENDOR_NAMES = frozenset(
    {"INDIVIDUAL CONSULTANT", "INDIVIDUAL", "VARIOUS", "UNKNOWN", "N/A", "NA", "NOT APPLICABLE"}
)


def _co_award_graph(
    db: Session,
    min_projects: int = 3,
    max_vendors: int = 60,
    assam_only: bool = False,
) -> NetworkGraphResponse:
    """Bipartite vendor-project graph of repeat winners across World Bank projects.

    A vendor appears when it won contracts in at least `min_projects` distinct projects.
    Edges link it to each project, weighted by award count. Repeat winners across many
    projects are a concentration signal worth reviewing; they are not evidence of wrongdoing.
    """
    project_id = Award.raw_data["project_id"].astext
    project_name = Award.raw_data["project_name"].astext

    query = db.query(
        Award.vendor_id,
        project_id.label("pid"),
        func.max(project_name).label("pname"),
        func.count(Award.award_id).label("n"),
        func.coalesce(func.sum(Award.award_amount_inr), 0).label("inr"),
    ).filter(project_id.isnot(None))
    if assam_only:
        query = query.filter(project_name.ilike("%assam%"))
    placeholders = db.query(Vendor.vendor_id).filter(func.upper(Vendor.normalized_name).in_(PLACEHOLDER_VENDOR_NAMES))
    query = query.filter(Award.vendor_id.notin_(placeholders.scalar_subquery()))
    rows = query.group_by(Award.vendor_id, project_id).all()

    if not rows:
        return NetworkGraphResponse(
            status="empty",
            mode="co_award",
            message="No contract awards with project identifiers are loaded.",
        )

    by_vendor: Dict[str, List] = defaultdict(list)
    for r in rows:
        by_vendor[str(r.vendor_id)].append(r)

    repeat = {v: rs for v, rs in by_vendor.items() if len(rs) >= min_projects}
    ranked = sorted(repeat.items(), key=lambda kv: (len(kv[1]), sum(float(r.inr) for r in kv[1])), reverse=True)
    chosen = dict(ranked[:max_vendors])

    if not chosen:
        return NetworkGraphResponse(
            status="empty",
            mode="co_award",
            message=f"No vendor won contracts in {min_projects} or more projects with the current filters.",
        )

    vendors = {str(v.vendor_id): v for v in db.query(Vendor).filter(Vendor.vendor_id.in_(list(chosen))).all()}

    nodes: List[NetworkNode] = []
    edges: List[NetworkEdge] = []
    projects: Dict[str, Dict] = {}
    for vid, rs in chosen.items():
        v = vendors.get(vid)
        total_inr = sum(float(r.inr) for r in rs)
        nodes.append(
            NetworkNode(
                id=vid,
                label=v.normalized_name if v else vid[:8],
                type="vendor",
                degree=len(rs),
                attributes={
                    "projects": len(rs),
                    "awards": sum(int(r.n) for r in rs),
                    "total_value_inr": round(total_inr, 2),
                    "country": v.country if v else None,
                },
            )
        )
        for r in rs:
            pid = f"project:{r.pid}"
            proj = projects.setdefault(pid, {"name": r.pname, "vendors": 0, "inr": 0.0, "code": r.pid})
            proj["vendors"] += 1
            proj["inr"] += float(r.inr)
            edges.append(
                NetworkEdge(
                    id=f"{vid[:8]}-{r.pid}",
                    source=vid,
                    target=pid,
                    weight=int(r.n),
                    type="awarded_in",
                    details={"awards": int(r.n), "value_inr": round(float(r.inr), 2)},
                )
            )

    for pid, p in projects.items():
        nodes.append(
            NetworkNode(
                id=pid,
                label=p["name"] or p["code"],
                type="project",
                degree=p["vendors"],
                attributes={"project_code": p["code"], "repeat_winners": p["vendors"], "value_inr": round(p["inr"], 2)},
            )
        )

    n_v, n_p = len(chosen), len(projects)
    density = round(len(edges) / (n_v * n_p), 4) if n_v and n_p else 0.0
    scope = "Assam projects" if assam_only else "all World Bank India projects"
    return NetworkGraphResponse(
        status="ready",
        mode="co_award",
        message=(
            f"{n_v} vendors that won contracts in {min_projects}+ projects ({scope}), "
            f"linked to the {n_p} projects they won in. Out of {len(repeat)} qualifying vendors, "
            f"the {n_v} with the most projects are shown."
        ),
        summary=NetworkGraphSummary(
            total_nodes=len(nodes),
            total_edges=len(edges),
            density=density,
            connected_components=_count_components([n.id for n in nodes], edges),
        ),
        nodes=nodes,
        edges=edges,
    )


def get_network_graph(
    db: Session,
    mode: str = "auto",
    min_edge_weight: int = 1,
    min_projects: int = 3,
    max_vendors: int = 60,
    assam_only: bool = False,
) -> NetworkGraphResponse:
    """co_bid: vendors bidding on the same tenders (needs bid rosters).
    co_award: repeat winners across World Bank projects.
    auto: co_bid when bid rosters exist, otherwise co_award."""
    if mode == "co_bid":
        return _co_bid_graph(db, min_edge_weight)
    if mode == "auto" and db.query(Bid.bid_id).limit(1).first() is not None:
        return _co_bid_graph(db, min_edge_weight)
    return _co_award_graph(db, min_projects=min_projects, max_vendors=max_vendors, assam_only=assam_only)
