"""test_retrain_and_labels.py
--------------------------
Integration and unit tests for Phase 10:
- Auditor dispositions, reasons, and metadata storage.
- Append-only trigger enforcement on auditor_labels table.
- GET /api/v1/labels/export and GET /labels/export (CSV & JSON).
- Retraining pipeline gate (<200 labels cleanly refused).
- Full retraining, holdout evaluation, and promotion flow tested ONLY with synthetic labels.
"""

import os
import uuid
from typing import Dict
from unittest.mock import MagicMock

import pandas as pd
import psycopg2
import pytest
from fastapi.testclient import TestClient
from psycopg2 import errors

from backend.db.models import AuditorLabel, Tender
from backend.db.session import SessionLocal, get_engine_url
from backend.main import app
from src.ml.retrain import (
    check_retraining_preconditions,
    evaluate_model_on_holdout,
    run_retraining_pipeline,
)

client = TestClient(app)


def is_postgres_available() -> bool:
    try:
        conn = psycopg2.connect(get_engine_url(), connect_timeout=2)
        conn.close()
        return True
    except Exception:
        return False


DB_AVAILABLE = is_postgres_available()


@pytest.fixture(scope="module")
def auditor_token() -> Dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": "auditor@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def senior_auditor_token() -> Dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": "senior.auditor@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ===========================================================================
# 1. RETRAINING PRECONDITIONS & GATE TESTS (<200 LABELS REFUSAL)
# ===========================================================================


def test_retraining_refuses_when_zero_labels():
    """Verify retraining refuses to execute cleanly when zero labels exist."""
    empty_df = pd.DataFrame(columns=["tender_id", "disposition"])
    is_ready, count, msg = check_retraining_preconditions(empty_df, min_labels=200)

    assert not is_ready
    assert count == 0
    assert "Retraining refused" in msg
    assert "minimum of 200" in msg


def test_retraining_refuses_when_below_200_labels():
    """Verify retraining refuses cleanly with 50 or 199 labels and explains why."""
    # Create 50 synthetic labels
    sample_df = pd.DataFrame(
        {
            "tender_id": [f"t-{i}" for i in range(50)],
            "disposition": ["Confirmed Issue" if i % 2 == 0 else "False Positive" for i in range(50)],
        }
    )
    is_ready, count, msg = check_retraining_preconditions(sample_df, min_labels=200)

    assert not is_ready
    assert count == 50
    assert "Retraining refused: Insufficient verified labels" in msg
    assert "Found 50 labeled cases" in msg
    assert "minimum of 200" in msg

    # Execute pipeline function directly
    result = run_retraining_pipeline(labels_df=sample_df, min_labels=200)
    assert result["status"] == "refused_insufficient_labels"
    assert result["promoted"] is False
    assert result["labeled_count"] == 50
    assert "minimum of 200" in result["message"]


def test_retraining_ignores_needs_info_towards_200_threshold():
    """Verify 'Needs Info' cases are not counted towards the 200 binary threshold."""
    df = pd.DataFrame(
        {
            "tender_id": [f"t-{i}" for i in range(250)],
            "disposition": ["Needs Info"] * 100 + ["Confirmed Issue"] * 80 + ["False Positive"] * 70,
        }
    )
    # Binary count is 80 + 70 = 150 < 200
    is_ready, count, msg = check_retraining_preconditions(df, min_labels=200)
    assert not is_ready
    assert count == 150
    assert "Found 150 labeled cases" in msg


# ===========================================================================
# 2. FULL RETRAINING & PROMOTION FLOW WITH SYNTHETIC LABELS (TEST ONLY)
# ===========================================================================


def test_retraining_flow_with_synthetic_labels(tmp_path):
    """Test full retraining, holdout evaluation, and promotion gate with synthetic data in test only."""
    # 1. Create a synthetic scored dataset
    n_samples = 300
    synthetic_tender_ids = [str(uuid.uuid4()) for _ in range(n_samples)]

    # Make synthetic features correlated with corruption
    np_rand = pd.Series(range(n_samples))
    is_issue = (np_rand % 3 != 0).astype(int)  # ~66% issues

    synthetic_scored_df = pd.DataFrame(
        {
            "tender_id": synthetic_tender_ids,
            "log_estimated_value": [10.0 + (3.0 if iss else 0.0) for iss in is_issue],
            "tender_submission_window_days": [3.0 if iss else 30.0 for iss in is_issue],
            "bidder_intensity_ratio": [1.0 if iss else 4.0 for iss in is_issue],
            "splitting_risk_score": [0.8 if iss else 0.1 for iss in is_issue],
            "benford_mad_score": [0.9 if iss else 0.2 for iss in is_issue],
            "is_single_bidder": [1 if iss else 0 for iss in is_issue],
            "is_short_window": [1 if iss else 0 for iss in is_issue],
            "is_near_statutory_threshold": [1 if iss else 0 for iss in is_issue],
            "buyer_anomaly_rate": [0.5 if iss else 0.05 for iss in is_issue],
            "risk_score": [85.0 if iss else 20.0 for iss in is_issue],
        }
    )
    temp_scored_csv = tmp_path / "synthetic_tenders_scored.csv"
    synthetic_scored_df.to_csv(temp_scored_csv, index=False)

    # 2. Create synthetic auditor labels (250 cases >= 200 threshold)
    synthetic_labels_df = pd.DataFrame(
        {
            "tender_id": synthetic_tender_ids[:250],
            "disposition": ["Confirmed Issue" if iss else "False Positive" for iss in is_issue[:250]],
            "user_email": "auditor.test@assam.gov.in",
            "reason": "Synthetic test verification rationale",
        }
    )

    # 3. Execute retraining pipeline with synthetic inputs
    models_dir = tmp_path / "models"
    result = run_retraining_pipeline(
        labels_df=synthetic_labels_df,
        min_labels=200,
        models_dir=models_dir,
        tenders_scored_path=temp_scored_csv,
    )

    assert result["status"] == "completed"
    assert result["labeled_count"] == 250
    assert result["train_size"] == 175  # 70% of 250
    assert result["holdout_size"] == 75  # 30% of 250
    assert "candidate_metrics" in result
    assert result["candidate_metrics"]["roc_auc"] >= 0.70

    # Model was promoted due to high discriminative performance
    assert result["promoted"] is True
    assert result["artifact_path"] is not None
    assert (models_dir / "promoted_retrained_model.joblib").exists()


# ===========================================================================
# 3. DATABASE DISPOSITIONS & IMMUTABLE APPEND-ONLY TRIGGER
# ===========================================================================


@pytest.mark.skipif(not DB_AVAILABLE, reason="Database not reachable")
def test_auditor_labels_append_only_trigger():
    """Verify that auditor_labels permits INSERT but strictly blocks UPDATE and DELETE."""
    conn = psycopg2.connect(get_engine_url())
    conn.autocommit = False

    # Get a real tender_id from database
    with conn.cursor() as cur:
        cur.execute("SELECT tender_id FROM tenders LIMIT 1;")
        row = cur.fetchone()
        assert row is not None
        tender_id = row[0]

        # 1. INSERT must succeed
        label_id = str(uuid.uuid4())
        cur.execute(
            """
            INSERT INTO auditor_labels (label_id, tender_id, disposition, user_email, reason)
            VALUES (%s, %s, 'Confirmed Issue', 'auditor@assam.gov.in', 'Procedural tender-splitting confirmed.')
            RETURNING label_id;
        """,
            (label_id, tender_id),
        )
        inserted_id = cur.fetchone()[0]
        assert str(inserted_id) == label_id

    conn.commit()

    # 2. UPDATE must be prohibited by append-only trigger
    with conn.cursor() as cur:
        with pytest.raises(errors.RaiseException) as exc_update:
            cur.execute(
                "UPDATE auditor_labels SET disposition = 'False Positive' WHERE label_id = %s;",
                (label_id,),
            )
        assert "auditor_labels is append-only" in str(exc_update.value)
    conn.rollback()

    # 3. DELETE must be prohibited by append-only trigger
    with conn.cursor() as cur:
        with pytest.raises(errors.RaiseException) as exc_delete:
            cur.execute(
                "DELETE FROM auditor_labels WHERE label_id = %s;",
                (label_id,),
            )
        assert "auditor_labels is append-only" in str(exc_delete.value)
    conn.rollback()

    conn.close()


# ===========================================================================
# 4. API ENDPOINTS: POST /labels, GET /labels/stats, GET /labels/export
# ===========================================================================


@pytest.mark.skipif(not DB_AVAILABLE, reason="Database not reachable")
def test_create_label_api_endpoint(auditor_token):
    """Verify POST /api/v1/labels stores an auditor disposition."""
    db = SessionLocal()
    tender = db.query(Tender).first()
    assert tender is not None
    tender_id_str = str(tender.tender_id)
    db.close()

    payload = {
        "tender_id": tender_id_str,
        "disposition": "Confirmed Issue",
        "reason": "Vendor submitted bid during off-hours with zero competing bidders.",
        "notes": "Verified by Senior Vigilance Cell inquiry team.",
        "metadata": {"inquiry_reference": "VIG/2026/044", "flags_verified": ["SINGLE_BIDDER"]},
    }

    res = client.post("/api/v1/labels", json=payload, headers=auditor_token)
    assert res.status_code == 201
    data = res.json()
    assert data["tender_id"] == tender_id_str
    assert data["disposition"] == "Confirmed Issue"
    assert data["who"] == "auditor@assam.gov.in" or data["user_email"] == "auditor@assam.gov.in"
    assert "Procedural" in data["reason"] or "Vendor" in data["reason"]


@pytest.mark.skipif(not DB_AVAILABLE, reason="Database not reachable")
def test_get_label_stats_api_endpoint(auditor_token):
    """Verify GET /api/v1/labels/stats returns counts and retraining readiness status."""
    res = client.get("/api/v1/labels/stats", headers=auditor_token)
    assert res.status_code == 200
    data = res.json()
    assert "total_labels" in data
    assert "confirmed_issues" in data
    assert "false_positives" in data
    assert "ready_for_retraining" in data
    assert "min_required_for_retraining" in data
    assert data["min_required_for_retraining"] == 200


@pytest.mark.skipif(not DB_AVAILABLE, reason="Database not reachable")
def test_get_labels_export_api_endpoints(auditor_token):
    """Verify GET /api/v1/labels/export and root GET /labels/export work in both CSV and JSON."""
    # 1. API v1 JSON export
    res_v1_json = client.get("/api/v1/labels/export?format=json", headers=auditor_token)
    assert res_v1_json.status_code == 200
    items = res_v1_json.json()
    assert isinstance(items, list)
    if items:
        item = items[0]
        assert "label_id" in item
        assert "tender_id" in item
        assert "disposition" in item
        assert "who" in item
        assert "when" in item
        assert "reason" in item

    # 2. API v1 CSV export
    res_v1_csv = client.get("/api/v1/labels/export?format=csv", headers=auditor_token)
    assert res_v1_csv.status_code == 200
    assert "text/csv" in res_v1_csv.headers["content-type"]
    assert "label_id,tender_id,disposition,who" in res_v1_csv.text

    # 3. Root shortcut GET /labels/export
    res_root = client.get("/labels/export?format=csv", headers=auditor_token)
    assert res_root.status_code == 200
    assert "text/csv" in res_root.headers["content-type"]
    assert "label_id,tender_id,disposition,who" in res_root.text
