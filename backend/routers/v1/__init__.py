"""API v1 router aggregations."""

from fastapi import APIRouter

from backend.routers.v1.audit import router as audit_router
from backend.routers.v1.auth import router as auth_router
from backend.routers.v1.buyers import router as buyers_router
from backend.routers.v1.documents import router as documents_router
from backend.routers.v1.health import router as health_router
from backend.routers.v1.investigations import router as investigations_router
from backend.routers.v1.labels import router as labels_router
from backend.routers.v1.network import router as network_router
from backend.routers.v1.pipeline import router as pipeline_router
from backend.routers.v1.scoring import router as scoring_router
from backend.routers.v1.stats import router as stats_router
from backend.routers.v1.tenders import router as tenders_router
from backend.routers.v1.vendors import router as vendors_router

api_v1_router = APIRouter()
api_v1_router.include_router(health_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(audit_router)
api_v1_router.include_router(tenders_router)
api_v1_router.include_router(buyers_router)
api_v1_router.include_router(vendors_router)
api_v1_router.include_router(stats_router)
api_v1_router.include_router(investigations_router)
api_v1_router.include_router(scoring_router)
api_v1_router.include_router(pipeline_router)
api_v1_router.include_router(network_router)
api_v1_router.include_router(labels_router)
api_v1_router.include_router(documents_router)

__all__ = ["api_v1_router"]
