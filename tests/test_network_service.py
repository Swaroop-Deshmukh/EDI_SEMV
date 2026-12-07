"""
test_network_service.py
-----------------------
Unit tests for vendor co-bidding network graph construction,
empty state handling, and API exposition.
"""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.core.auth import get_current_user
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.models import Bid, Vendor
from backend.db.session import get_db
from backend.main import app
from backend.services.network_service import get_network_graph


def test_network_graph_empty_state_without_multi_bidder_data():
    """Verify that when no multi-bidder records exist, network service returns transparent empty state."""
    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.all.return_value = []
    mock_db.query.return_value.count.return_value = 46  # 46 winning contractors

    resp = get_network_graph(mock_db, mode="co_bid")
    assert resp.status == "awaiting_multi_bidder_data"
    assert len(resp.nodes) == 0
    assert len(resp.edges) == 0
    assert "Option C" in resp.message
    assert "World Bank" in resp.message


def test_network_graph_with_active_co_bidding_data():
    """Verify that when multi-bidder bids exist, network service constructs nodes, edges, and degrees."""
    v1_id = uuid4()
    v2_id = uuid4()
    v3_id = uuid4()

    t1_id = uuid4()
    t2_id = uuid4()

    # Tender 1: V1, V2, V3 all bid
    # Tender 2: V2, V3 bid together again
    mock_bids = [
        (t1_id, v1_id),
        (t1_id, v2_id),
        (t1_id, v3_id),
        (t2_id, v2_id),
        (t2_id, v3_id),
    ]

    v1 = Vendor(
        vendor_id=v1_id, raw_name="Vendor One Pvt Ltd", normalized_name="VENDOR ONE PVT LTD", source="assam_state"
    )
    v2 = Vendor(vendor_id=v2_id, raw_name="Vendor Two Ltd", normalized_name="VENDOR TWO LTD", source="assam_state")
    v3 = Vendor(vendor_id=v3_id, raw_name="Vendor Three LLP", normalized_name="VENDOR THREE LLP", source="assam_state")

    mock_db = MagicMock()
    # First query is for bids
    mock_db.query.return_value.filter.return_value.all.side_effect = [
        mock_bids,
        [v1, v2, v3],
    ]

    resp = get_network_graph(mock_db, mode="co_bid", min_edge_weight=1)
    assert resp.status == "ready"
    assert len(resp.nodes) == 3
    assert len(resp.edges) == 3

    # Check edge weights: V2 and V3 co-bid twice (weight=2)
    edge_v2_v3 = next(
        e for e in resp.edges if (e.source == str(min(v2_id, v3_id)) and e.target == str(max(v2_id, v3_id)))
    )
    assert edge_v2_v3.weight == 2

    # Check degrees
    node_v2 = next(n for n in resp.nodes if n.id == str(v2_id))
    assert node_v2.degree == 2  # connected to v1 and v3


def test_api_network_endpoint_http_200():
    """Verify GET /api/v1/network endpoint responds with 200 and schema."""
    mock_user = CurrentUser(
        user_id=uuid4(),
        email="auditor@assam.gov.in",
        full_name="Assam Auditor",
        role=RoleEnum.AUDITOR.value,
        is_authenticated=True,
    )

    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.all.return_value = []
    mock_db.query.return_value.count.return_value = 0

    app.dependency_overrides[get_current_user] = lambda: mock_user
    app.dependency_overrides[get_db] = lambda: mock_db

    client = TestClient(app)
    resp = client.get("/api/v1/network")
    assert resp.status_code == 200
    data = resp.json()
    assert "status" in data
    assert "nodes" in data
    assert "edges" in data
    assert "summary" in data

    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_db, None)


def _auditor_headers(client):
    res = client.post("/api/v1/auth/login", json={"email": "auditor@assam.gov.in", "password": "Auditor@2026"})
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_co_award_graph_is_bipartite_and_respects_filters():
    from fastapi.testclient import TestClient

    from backend.main import app

    client = TestClient(app)
    headers = _auditor_headers(client)
    res = client.get(
        "/api/v1/network", params={"mode": "co_award", "min_projects": 3, "max_vendors": 20}, headers=headers
    )
    assert res.status_code == 200
    body = res.json()
    if body["status"] != "ready":
        return  # no award data loaded in this database
    nodes = {n["id"]: n for n in body["nodes"]}
    vendors = [n for n in body["nodes"] if n["type"] == "vendor"]
    assert 0 < len(vendors) <= 20
    assert all(n["attributes"]["projects"] >= 3 for n in vendors)
    for e in body["edges"]:
        assert nodes[e["source"]]["type"] == "vendor" and nodes[e["target"]]["type"] == "project"
    assert body["summary"]["total_nodes"] == len(body["nodes"])
    assert body["summary"]["total_edges"] == len(body["edges"])
    # Placeholder supplier names (anonymised individual hires) are never shown as vendors.
    from backend.services.network_service import PLACEHOLDER_VENDOR_NAMES

    assert not any(v["label"].upper() in PLACEHOLDER_VENDOR_NAMES for v in vendors)


def test_network_rejects_unknown_mode():
    from fastapi.testclient import TestClient

    from backend.main import app

    client = TestClient(app)
    assert client.get("/api/v1/network", params={"mode": "bogus"}, headers=_auditor_headers(client)).status_code == 422
