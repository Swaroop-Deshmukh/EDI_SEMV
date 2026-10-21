"""Tests for Phase 8: One-command run, CI, scheduling, monitoring, and pipeline status."""

import json
import logging
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.core.auth import get_current_user
from backend.core.logging import JSONFormatter
from backend.core.metrics import (
    HTTP_REQUEST_DURATION_SECONDS,
    HTTP_REQUESTS_TOTAL,
    PIPELINE_RUNS_TOTAL,
    get_metrics_payload,
    get_prometheus_metrics,
)
from backend.core.rbac import CurrentUser, RoleEnum
from backend.core.scheduler import (
    get_scheduler,
    is_scheduler_running,
    shutdown_scheduler,
    start_scheduler,
)
from backend.db.models import PipelineRun
from backend.db.session import get_db
from backend.main import app
from backend.schemas.pipeline import PipelineRunResponse, TriggerPipelineRequest
from backend.services.pipeline_job import execute_pipeline_job


def test_json_formatter_serializes_structured_log():
    """Verify that JSONFormatter produces valid JSON with expected telemetry fields."""
    formatter = JSONFormatter()
    record = logging.LogRecord(
        name="test_logger",
        level=logging.INFO,
        pathname=__file__,
        lineno=42,
        msg="Test event occurred for tender %s",
        args=("T-999",),
        exc_info=None,
    )
    formatted = formatter.format(record)
    data = json.loads(formatted)

    assert data["level"] == "INFO"
    assert data["logger"] == "test_logger"
    assert "Test event occurred for tender T-999" in data["message"]
    assert "timestamp" in data


def test_metrics_payload_contains_prometheus_format():
    """Verify Prometheus metrics payload generates valid metrics text with custom gauges/counters."""
    payload, content_type = get_metrics_payload()
    assert "text/plain" in content_type
    assert isinstance(payload, bytes)
    text = payload.decode("utf-8")
    assert "procurement_http_requests_total" in text
    assert "procurement_pipeline_runs_total" in text


def test_metrics_endpoint_http_200():
    """Verify /metrics endpoint responds with Prometheus exposition format."""
    client = TestClient(app)
    resp = client.get("/metrics")
    assert resp.status_code == 200
    assert "text/plain" in resp.headers["content-type"]
    assert "procurement_http_requests_total" in resp.text


def test_api_v1_metrics_endpoint():
    """Verify /api/v1/metrics endpoint also responds cleanly."""
    client = TestClient(app)
    resp = client.get("/api/v1/metrics")
    assert resp.status_code == 200
    assert "procurement" in resp.text


def test_health_endpoints():
    """Verify /health live check endpoint."""
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"


def test_scheduler_lifecycle():
    """Verify scheduler startup, status check, and clean shutdown."""
    with patch("backend.core.scheduler.BackgroundScheduler") as MockSched:
        mock_instance = MagicMock()
        mock_instance.running = True
        MockSched.return_value = mock_instance

        # Test starting
        sched = start_scheduler()
        assert sched is not None
        mock_instance.add_job.assert_called_once()
        mock_instance.start.assert_called_once()
        assert is_scheduler_running() is True

        # Test double start does not crash
        sched2 = start_scheduler()
        assert sched2 == sched

        # Test shutdown
        shutdown_scheduler()
        mock_instance.shutdown.assert_called_once()
        assert is_scheduler_running() is False


def test_execute_pipeline_job_logic():
    """Test execute_pipeline_job persists run entry and returns PipelineRun."""
    with patch("backend.services.pipeline_job.SessionLocal") as MockSessionLocal:
        mock_db = MagicMock()
        MockSessionLocal.return_value = mock_db
        mock_db.query.return_value.count.return_value = 10
        mock_db.query.return_value.filter.return_value.count.return_value = 2

        res = execute_pipeline_job(trigger_type="manual")
        assert res is not None
        assert res.trigger_type == "manual"
        assert res.status == "success"
        assert res.records_ingested == 10
        assert res.records_scored == 10
        assert res.anomalies_detected == 2
        assert mock_db.commit.called


def test_pipeline_router_trigger_and_list():
    """Test POST /api/v1/pipeline/run and GET /api/v1/pipeline/runs with auditor credentials."""
    mock_user = CurrentUser(
        id=uuid4(),
        email="lead_auditor@audit.gov",
        full_name="Lead Auditor",
        role=RoleEnum.SENIOR_AUDITOR,
        is_active=True,
    )

    test_run_id = uuid4()
    mock_run = PipelineRun(
        run_id=test_run_id,
        trigger_type="manual",
        status="success",
        started_at=datetime.now(timezone.utc),
        completed_at=datetime.now(timezone.utc),
        duration_seconds=1.2,
        records_ingested=15,
        records_scored=15,
        anomalies_detected=3,
        error_message=None,
    )

    app.dependency_overrides[get_current_user] = lambda: mock_user

    with patch("backend.routers.v1.pipeline.execute_pipeline_job") as mock_exec:
        mock_exec.return_value = mock_run

        client = TestClient(app)
        resp = client.post("/api/v1/pipeline/run", json={"trigger_type": "manual"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["trigger_type"] == "manual"
        assert data["status"] == "success"
        assert data["records_ingested"] == 15

    # Test list endpoint with mocked DB session
    mock_db = MagicMock()
    mock_db.query.return_value.order_by.return_value.count.return_value = 1
    mock_db.query.return_value.order_by.return_value.offset.return_value.limit.return_value.all.return_value = [
        mock_run
    ]
    app.dependency_overrides[get_db] = lambda: mock_db

    client = TestClient(app)
    list_resp = client.get("/api/v1/pipeline/runs?page=1&page_size=10")
    assert list_resp.status_code == 200
    list_data = list_resp.json()
    assert list_data["total"] == 1
    assert len(list_data["items"]) == 1
    assert list_data["items"][0]["status"] == "success"

    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_db, None)
