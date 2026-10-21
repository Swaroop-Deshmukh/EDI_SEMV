"""Prometheus metrics registry and instrumentation for the Public Procurement Auditor."""

from prometheus_client import (
    CONTENT_TYPE_LATEST,
    REGISTRY,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)

# Shared Metrics Registry
registry = REGISTRY

# --- HTTP Request Metrics ---
HTTP_REQUESTS_TOTAL = Counter(
    "procurement_http_requests_total",
    "Total HTTP requests received by endpoint and status code",
    ["method", "endpoint", "status"],
    registry=registry,
)

HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "procurement_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "endpoint"],
    buckets=[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0],
    registry=registry,
)

# --- Procurement Portfolio Gauges ---
TENDERS_TOTAL = Gauge(
    "procurement_tenders_total",
    "Current total volume of published tenders in the procurement database",
    registry=registry,
)

HIGH_RISK_TENDERS_TOTAL = Gauge(
    "procurement_high_risk_tenders_total",
    "Number of tender notices classified into High or Critical risk bands",
    registry=registry,
)

ACTIVE_INVESTIGATIONS_TOTAL = Gauge(
    "procurement_active_investigations_total",
    "Number of open or escalated auditor investigation dossiers",
    registry=registry,
)

# --- Pipeline & Rescoring Telemetry ---
PIPELINE_RUNS_TOTAL = Counter(
    "procurement_pipeline_runs_total",
    "Total count of ingestion/rescoring pipeline executions",
    ["trigger_type", "status"],
    registry=registry,
)

PIPELINE_LAST_RUN_DURATION_SECONDS = Gauge(
    "procurement_pipeline_last_run_duration_seconds",
    "Execution duration in seconds of the most recent pipeline run",
    registry=registry,
)

PIPELINE_LAST_RUN_RECORDS_INGESTED = Gauge(
    "procurement_pipeline_last_run_records_ingested",
    "Total rows ingested during the most recent pipeline run",
    registry=registry,
)

PIPELINE_LAST_RUN_RECORDS_SCORED = Gauge(
    "procurement_pipeline_last_run_records_scored",
    "Total notices rescored by the ML model during the most recent run",
    registry=registry,
)

PIPELINE_LAST_RUN_ANOMALIES_DETECTED = Gauge(
    "procurement_pipeline_last_run_anomalies_detected",
    "Total anomalies flagged during the most recent pipeline run",
    registry=registry,
)


def get_prometheus_metrics() -> bytes:
    """Export Prometheus plain-text formatted metrics."""
    return generate_latest(registry)


def get_metrics_payload() -> tuple[bytes, str]:
    """Export Prometheus metrics bytes and latest text content-type."""
    return generate_latest(registry), CONTENT_TYPE_LATEST
