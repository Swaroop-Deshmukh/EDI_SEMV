"""
test_api.py
-----------
Comprehensive integration test suite for the FastAPI service:
- All endpoints tested via Starlette/httpx TestClient.
- Multi-dimensional filters, sorting, and pagination edges.
- Error handling, uniform JSON error structures, and Request IDs.
- Investigation lifecycle, notes, evidence metadata, and audit log records.
- Single tender real-time scoring with Isolation Forest and SHAP explanations.
"""

import os
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.db.session import SessionLocal, get_engine_url
from backend.db.models import AuditLog, Tender, Buyer
import psycopg2

client = TestClient(app)


def is_postgres_available(url: str) -> bool:
    try:
        conn = psycopg2.connect(url, connect_timeout=2)
        conn.close()
        return True
    except Exception:
        return False


DB_AVAILABLE = is_postgres_available(get_engine_url())


@pytest.fixture(scope="module")
def auditor_headers():
    res = client.post("/api/v1/auth/login", json={"email": "auditor@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def senior_headers():
    res = client.post("/api/v1/auth/login", json={"email": "senior.auditor@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def sample_tender_id():
    """Fetch an existing tender ID from the database for testing."""
    if not DB_AVAILABLE:
        pytest.skip("PostgreSQL database is offline")
    db = SessionLocal()
    tender = db.query(Tender).first()
    assert tender is not None, "Database has no tenders"
    t_id = str(tender.tender_id)
    db.close()
    return t_id


@pytest.fixture(scope="module")
def sample_buyer_id():
    """Fetch an existing buyer ID from the database for testing."""
    if not DB_AVAILABLE:
        pytest.skip("PostgreSQL database is offline")
    db = SessionLocal()
    buyer = db.query(Buyer).first()
    assert buyer is not None, "Database has no buyers"
    b_id = str(buyer.buyer_id)
    db.close()
    return b_id


# ==============================================================================
# 1. Health & Readiness Probes
# ==============================================================================

def test_health_probe():
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert "version" in data
    assert "timestamp" in data
    assert "x-request-id" in res.headers
    assert "x-process-time" in res.headers


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_readiness_probe():
    res = client.get("/ready")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ready"
    assert data["database"] == "connected"


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_api_v1_health_routes():
    res1 = client.get("/api/v1/health")
    assert res1.status_code == 200
    res2 = client.get("/api/v1/ready")
    assert res2.status_code == 200


# ==============================================================================
# 2. Tenders List, Filters, Sorting & Pagination
# ==============================================================================

@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_default_list():
    res = client.get("/api/v1/tenders")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 34232
    assert len(data["items"]) == 20
    assert data["page"] == 1
    assert data["page_size"] == 20
    assert data["total_pages"] == 1712


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_pagination_edges():
    # Page size 5
    res = client.get("/api/v1/tenders?page=2&page_size=5")
    assert res.status_code == 200
    data = res.json()
    assert len(data["items"]) == 5
    assert data["page"] == 2

    # Beyond total pages
    res_empty = client.get("/api/v1/tenders?page=99999&page_size=20")
    assert res_empty.status_code == 200
    data_empty = res_empty.json()
    assert len(data_empty["items"]) == 0
    assert data_empty["total"] == 34232


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_filter_category():
    res = client.get("/api/v1/tenders?category=Works&page_size=10")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] > 0
    for item in data["items"]:
        assert item["category"] == "Works"


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_filter_risk_band():
    res = client.get("/api/v1/tenders?risk_band=High&page_size=10")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 117
    for item in data["items"]:
        assert item["risk_band"] == "High"
        assert item["risk_score"] is not None


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_filter_value_range():
    res = client.get("/api/v1/tenders?min_value=50000000.0&max_value=100000000.0&page_size=10")
    assert res.status_code == 200
    data = res.json()
    for item in data["items"]:
        assert 50000000.0 <= item["estimated_value"] <= 100000000.0


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_full_text_search():
    res = client.get("/api/v1/tenders?search=Bridge&page_size=10")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] > 0
    assert len(data["items"]) > 0


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tenders_sorting():
    # Descending by risk score
    res_desc = client.get("/api/v1/tenders?sort_by=risk_score&sort_order=desc&page_size=5")
    assert res_desc.status_code == 200
    items_desc = res_desc.json()["items"]
    scores_desc = [it["risk_score"] for it in items_desc]
    assert scores_desc == sorted(scores_desc, reverse=True)


# ==============================================================================
# 3. Tender Detail & Error Handling
# ==============================================================================

@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tender_detail_valid(sample_tender_id):
    res = client.get(f"/api/v1/tenders/{sample_tender_id}")
    assert res.status_code == 200
    data = res.json()
    assert data["tender_id"] == sample_tender_id
    assert "score" in data
    assert "drivers" in data
    assert "items" in data
    assert "milestones" in data


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_tender_detail_not_found():
    non_existent_id = uuid4()
    res = client.get(f"/api/v1/tenders/{non_existent_id}")
    assert res.status_code == 404
    err = res.json()
    assert "error" in err
    assert err["error"]["code"] == "NOT_FOUND"
    assert "request_id" in err["error"]


def test_tender_detail_invalid_uuid():
    res = client.get("/api/v1/tenders/not-a-valid-uuid")
    assert res.status_code == 422
    err = res.json()
    assert "error" in err
    assert err["error"]["code"] == "VALIDATION_ERROR"


# ==============================================================================
# 4. Buyers Endpoints & Risk Aggregations
# ==============================================================================

@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_buyers_list_and_stats(auditor_headers):
    res = client.get("/api/v1/buyers?page=1&page_size=10", headers=auditor_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 101
    assert len(data["items"]) == 10
    first = data["items"][0]
    assert "stats" in first
    assert first["stats"]["total_tenders"] > 0
    assert first["stats"]["total_estimated_value"] >= 0


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_buyers_search(auditor_headers):
    res = client.get("/api/v1/buyers?search=Tourism", headers=auditor_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    assert "Tourism" in data["items"][0]["buyer_name"]


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_buyer_detail_valid(sample_buyer_id, auditor_headers):
    res = client.get(f"/api/v1/buyers/{sample_buyer_id}", headers=auditor_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["buyer_id"] == sample_buyer_id
    assert "risk_distribution" in data
    assert "stage_distribution" in data


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_buyer_detail_not_found(auditor_headers):
    res = client.get(f"/api/v1/buyers/{uuid4()}", headers=auditor_headers)
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"


# ==============================================================================
# 5. Stats Overview & KPIs
# ==============================================================================

@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_stats_overview(auditor_headers):
    res = client.get("/api/v1/stats/overview", headers=auditor_headers)
    assert res.status_code == 200
    data = res.json()
    kpis = data["kpis"]
    assert kpis["total_tenders"] == 34232
    assert kpis["total_volume_inr"] > 0
    assert kpis["high_risk_count"] == 117
    assert kpis["critical_risk_count"] == 1

    dist = data["risk_distribution"]
    bands = [d["band"] for d in dist]
    assert "Low" in bands
    assert "Medium" in bands
    assert "High" in bands
    assert "Critical" in bands

    trends = data["trends"]
    assert len(trends) > 0


# ==============================================================================
# 6. Investigation Workflows & Audit Log Logging
# ==============================================================================

@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_investigation_lifecycle_and_audit(sample_tender_id, auditor_headers, senior_headers):
    # 1. Create investigation
    create_payload = {
        "tender_id": sample_tender_id,
        "title": "Suspected Collusion Pattern in Tender Bids",
        "priority": "High",
        "summary": "Flagged by forensic rules for single-bidder and compressed window.",
    }
    res_create = client.post("/api/v1/investigations", json=create_payload, headers=auditor_headers)
    assert res_create.status_code == 201
    case = res_create.json()
    inv_id = case["investigation_id"]
    assert case["status"] == "Open"
    assert case["priority"] == "High"

    # 2. Add note
    note_payload = {
        "note_text": "Auditor conducted initial verification of supplier submission logs.",
    }
    res_note = client.post(f"/api/v1/investigations/{inv_id}/notes", json=note_payload, headers=auditor_headers)
    assert res_note.status_code == 201
    assert res_note.json()["note_text"] == note_payload["note_text"]

    # 3. Attach evidence metadata
    ev_payload = {
        "file_name": "procurement_committee_minutes.pdf",
        "file_path": "/secure/evidence/committee_minutes_2021.pdf",
        "file_size_bytes": 1048576,
        "mime_type": "application/pdf",
        "description": "Signed minutes from the technical evaluation committee.",
    }
    res_ev = client.post(f"/api/v1/investigations/{inv_id}/evidence", json=ev_payload, headers=auditor_headers)
    assert res_ev.status_code == 201
    assert res_ev.json()["file_name"] == ev_payload["file_name"]

    # 4. Status update (escalation requires Senior Auditor)
    update_payload = {
        "status": "Escalated",
        "summary": "Escalated to internal vigilance committee for further forensic examination.",
    }
    res_up = client.patch(f"/api/v1/investigations/{inv_id}", json=update_payload, headers=senior_headers)
    assert res_up.status_code == 200
    assert res_up.json()["status"] == "Escalated"

    # 5. Read back detail
    res_get = client.get(f"/api/v1/investigations/{inv_id}", headers=auditor_headers)
    assert res_get.status_code == 200
    detail = res_get.json()
    assert len(detail["notes"]) >= 1
    assert len(detail["evidence"]) >= 1

    # 6. Verify database audit_log records
    db = SessionLocal()
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.entity_id == str(inv_id))
        .order_by(AuditLog.created_at.asc())
        .all()
    )
    actions = [l.action for l in logs]
    assert "INVESTIGATION_CREATED" in actions
    assert "INVESTIGATION_NOTE_ADDED" in actions
    assert "INVESTIGATION_EVIDENCE_ATTACHED" in actions
    assert "INVESTIGATION_STATUS_CHANGED" in actions
    db.close()


@pytest.mark.skipif(not DB_AVAILABLE, reason="PostgreSQL database is offline")
def test_investigation_create_invalid_tender(auditor_headers):
    payload = {
        "tender_id": str(uuid4()),
        "title": "Invalid Tender Case",
        "priority": "Low",
    }
    res = client.post("/api/v1/investigations", json=payload, headers=auditor_headers)
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"


# ==============================================================================
# 7. Single Tender Real-time Scoring Service
# ==============================================================================

def test_scoring_high_risk_notice(senior_headers):
    payload = {
        "title": "High Value Critical Infrastructure Works",
        "category": "Works",
        "procurement_method": "Single",
        "estimated_value": 85000000.0,  # ₹8.5 Crore
        "number_of_tenderers": 1,
        "submission_window_days": 1.5,
        "duration_days": 180,
        "date_inversion_flag": 0,
        "is_published_weekend": 1,
    }
    res = client.post("/api/v1/scoring/score", json=payload, headers=senior_headers)
    assert res.status_code == 200
    score_data = res.json()
    assert score_data["risk_score"] >= 55.0  # High or Critical
    assert score_data["risk_band"] in ("High", "Critical")
    assert "SINGLE_BIDDER" in score_data["red_flags"]
    assert "ABNORMALLY_SHORT_WINDOW" in score_data["red_flags"]
    assert len(score_data["top_drivers"]) == 3
    assert "Primary model risk indicators" in score_data["audit_explanation"]


def test_scoring_low_risk_notice(senior_headers):
    payload = {
        "title": "Routine Consumables Procurement",
        "category": "Goods",
        "procurement_method": "Open Tender",
        "estimated_value": 1500000.0,
        "number_of_tenderers": 6,
        "submission_window_days": 30.0,
        "duration_days": 30,
        "date_inversion_flag": 0,
        "is_published_weekend": 0,
    }
    res = client.post("/api/v1/scoring/score", json=payload, headers=senior_headers)
    assert res.status_code == 200
    score_data = res.json()
    assert score_data["risk_score"] < 30.0
    assert score_data["risk_band"] == "Low"
    assert score_data["red_flags"] == "NONE"
    assert len(score_data["top_drivers"]) == 3
