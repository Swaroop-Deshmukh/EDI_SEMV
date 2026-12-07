"""Router for health and readiness probes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.core.errors import AppException
from backend.core.metrics import CONTENT_TYPE_LATEST, get_prometheus_metrics
from backend.db.session import get_db
from backend.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get(
    "/metrics",
    summary="Prometheus telemetry metrics",
    description="Returns system and domain metrics in Prometheus format.",
    include_in_schema=False,
)
def prometheus_metrics():
    return Response(content=get_prometheus_metrics(), media_type=CONTENT_TYPE_LATEST)


@router.get(
    "/health",
    response_model=HealthResponse,
    status_code=status.HTTP_200_OK,
    summary="Liveness check",
    description="Returns service liveness status and version.",
)
def health_check():
    return HealthResponse(
        status="healthy",
        timestamp=datetime.now(timezone.utc).isoformat(),
        version=settings.APP_VERSION,
        database="unknown",
    )


@router.get(
    "/ready",
    response_model=HealthResponse,
    status_code=status.HTTP_200_OK,
    summary="Readiness check",
    description="Validates database connectivity and service readiness.",
)
def readiness_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1;"))
        db_status = "connected"
    except Exception as exc:
        raise AppException(
            message=f"Database connection failed: {exc}",
            code="DATABASE_UNAVAILABLE",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return HealthResponse(
        status="ready",
        timestamp=datetime.now(timezone.utc).isoformat(),
        version=settings.APP_VERSION,
        database=db_status,
    )
