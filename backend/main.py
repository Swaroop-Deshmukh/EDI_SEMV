"""FastAPI application factory and entry point."""

import json
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.core.config import settings, validate_runtime_settings
from backend.core.errors import (
    AppException,
    app_exception_handler,
    generic_exception_handler,
    http_exception_handler,
    validation_exception_handler,
)
from backend.core.logging import get_logger, setup_logging
from backend.core.middleware import (
    RateLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)
from backend.routers.v1 import api_v1_router
from backend.routers.v1.health import router as root_health_router

setup_logging()
logger = get_logger("app")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan context for startup and shutdown procedures."""
    logger.info(
        "Starting up %s v%s in %s environment...", settings.APP_NAME, settings.APP_VERSION, settings.ENVIRONMENT
    )
    # Refuse to boot an unsafe production configuration; warn elsewhere.
    problems = validate_runtime_settings(settings)
    if problems and settings.is_production:
        raise RuntimeError("Unsafe production configuration: " + " ".join(problems))
    for problem in problems:
        logger.warning("Configuration warning (development only): %s", problem)

    if settings.SEED_DEMO_USERS and not settings.is_production:
        try:
            from backend.db.session import SessionLocal
            from backend.services.user_service import ensure_demo_users

            with SessionLocal() as db:
                ensure_demo_users(db)
        except Exception as exc:
            logger.warning("Demo users could not be seeded: %s", exc)

    # Preload model in background or cache
    try:
        from backend.services.scoring_service import get_loaded_model

        get_loaded_model()
        logger.info("Successfully loaded and cached machine learning model.")
    except Exception as exc:
        logger.warning("Model could not be pre-loaded at startup: %s", exc)

    # Start automated background ingestion & rescoring scheduler
    try:
        from backend.core.scheduler import start_scheduler

        start_scheduler()
    except Exception as exc:
        logger.warning("Background scheduler could not be started: %s", exc)

    yield

    # Shutdown background scheduler
    try:
        from backend.core.scheduler import shutdown_scheduler

        shutdown_scheduler()
    except Exception:
        pass

    logger.info("Shutting down %s...", settings.APP_NAME)


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "Forensic anomaly detection, calibrated risk scoring, and investigation workflow API "
            "for Indian public procurement tenders (Assam OCDS)."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    # 1. Custom Exception Handlers for uniform error responses
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(Exception, generic_exception_handler)

    # 2. Middlewares (Executed in reverse order of addition)
    # Security Headers (OWASP)
    app.add_middleware(SecurityHeadersMiddleware)
    # Rate Limiting
    app.add_middleware(
        RateLimitMiddleware,
        requests_per_minute=settings.RATE_LIMIT_PER_MINUTE,
        enabled=settings.RATE_LIMIT_ENABLED,
    )
    # Request ID and Latency Tracking
    app.add_middleware(RequestContextMiddleware)
    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
        allow_methods=settings.CORS_ALLOW_METHODS,
        allow_headers=settings.CORS_ALLOW_HEADERS,
    )

    # 3. Mount Routers
    # Direct root health & ready probes
    app.include_router(root_health_router)

    from fastapi import Response

    from backend.core.metrics import CONTENT_TYPE_LATEST, get_prometheus_metrics

    @app.get("/metrics", include_in_schema=False)
    def root_metrics():
        return Response(content=get_prometheus_metrics(), media_type=CONTENT_TYPE_LATEST)

    # Root alias for labels export
    from typing import Optional

    from fastapi import Depends, Query
    from sqlalchemy.orm import Session

    from backend.core.auth import require_role
    from backend.core.rbac import CurrentUser, RoleEnum
    from backend.db.session import get_db
    from backend.routers.v1.labels import export_dispositions

    @app.get(
        "/labels/export", tags=["Auditor Labels & Dispositions"], summary="Export auditor dispositions (root shortcut)"
    )
    def root_export_labels(
        disposition: Optional[str] = Query(default=None),
        format: str = Query(default="json"),
        current_user: CurrentUser = Depends(
            require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
        ),
        db: Session = Depends(get_db),
    ):
        return export_dispositions(disposition=disposition, format=format, current_user=current_user, db=db)

    # API v1 routes
    app.include_router(api_v1_router, prefix=settings.API_V1_PREFIX)

    return app


app = create_app()


def export_openapi_schema(output_path: Path = Path("docs/openapi.json")) -> None:
    """Export the auto-generated OpenAPI JSON schema to a destination file."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    schema = app.openapi()
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(schema, f, indent=2)
    logger.info("Exported OpenAPI schema to %s", output_path)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
