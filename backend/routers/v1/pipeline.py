"""Router for managing and monitoring ingestion and rescoring pipeline runs."""

from typing import List

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.core.auth import require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.models import PipelineRun
from backend.db.session import get_db
from backend.schemas.common import PaginatedResponse
from backend.schemas.pipeline import PipelineRunResponse, TriggerPipelineRequest
from backend.services.pipeline_job import execute_pipeline_job

router = APIRouter(prefix="/pipeline", tags=["Pipeline & Operations Telemetry"])


@router.post(
    "/run",
    response_model=PipelineRunResponse,
    status_code=status.HTTP_200_OK,
    summary="Trigger on-demand ingestion and rescoring job",
    description="Executes the forensic ingestion and rescoring pipeline immediately. Restricted to Senior Auditor and Administrator.",
)
def trigger_run(
    payload: TriggerPipelineRequest = TriggerPipelineRequest(),
    current_user: CurrentUser = Depends(require_role(RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)),
):
    run_entry = execute_pipeline_job(trigger_type=payload.trigger_type)
    return PipelineRunResponse.model_validate(run_entry)


@router.get(
    "/runs",
    response_model=PaginatedResponse[PipelineRunResponse],
    status_code=status.HTTP_200_OK,
    summary="List pipeline run history and performance metrics",
    description="Retrieve paginated history of scheduled and on-demand pipeline runs. Restricted to Senior Auditor and Administrator.",
)
def list_runs(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    current_user: CurrentUser = Depends(require_role(RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    query = db.query(PipelineRun).order_by(PipelineRun.started_at.desc())
    total = query.count()
    total_pages = max(1, (total + page_size - 1) // page_size)
    runs = query.offset((page - 1) * page_size).limit(page_size).all()

    items = [PipelineRunResponse.model_validate(r) for r in runs]
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
