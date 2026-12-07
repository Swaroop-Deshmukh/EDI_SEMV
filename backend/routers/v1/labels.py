"""Router for managing and exporting auditor dispositions and feedback loop training labels."""

from typing import List, Optional, Union
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from backend.core.auth import get_current_user, require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.schemas.common import PaginatedResponse
from backend.schemas.label import (
    AuditorLabelCreate,
    AuditorLabelResponse,
    AuditorLabelStatsResponse,
)
from backend.services.label_service import (
    create_label,
    export_labels,
    get_label_stats,
    get_labels,
)

router = APIRouter(prefix="/labels", tags=["Auditor Labels & Dispositions"])


@router.post(
    "",
    response_model=AuditorLabelResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record auditor disposition label",
    description="Store an auditor disposition assessment ('Confirmed Issue', 'False Positive', 'Needs Info') "
    "with mandatory factual rationale. Strictly append-only; recorded in tamper-evident audit log.",
)
def record_disposition(
    payload: AuditorLabelCreate,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    try:
        return create_label(
            db=db,
            data=payload,
            user_id=current_user.user_id,
            user_email=current_user.email,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.get(
    "",
    response_model=PaginatedResponse[AuditorLabelResponse],
    status_code=status.HTTP_200_OK,
    summary="List auditor disposition labels",
    description="Retrieve paginated auditor disposition labels with optional disposition or tender filters.",
)
def list_dispositions(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    disposition: Optional[str] = Query(default=None, description="Filter by disposition"),
    tender_id: Optional[UUID] = Query(default=None, description="Filter by tender UUID"),
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR, RoleEnum.PUBLIC)
    ),
    db: Session = Depends(get_db),
):
    return get_labels(
        db=db,
        page=page,
        page_size=page_size,
        disposition=disposition,
        tender_id=tender_id,
    )


@router.get(
    "/stats",
    response_model=AuditorLabelStatsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get label counts and retraining readiness",
    description="Aggregates verified auditor dispositions and evaluates whether the 200-label threshold "
    "is met to activate supervised model comparison and promotion.",
)
def label_stats(
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR, RoleEnum.PUBLIC)
    ),
    db: Session = Depends(get_db),
):
    return get_label_stats(db=db)


@router.get(
    "/export",
    summary="Export auditor dispositions and labels",
    description="Export auditor dispositions with who, when, and reason in JSON or CSV format. "
    "Supports ?format=json (default) or ?format=csv.",
)
def export_dispositions(
    disposition: Optional[str] = Query(default=None, description="Filter by disposition"),
    format: str = Query(default="json", description="Export format: 'json' or 'csv'"),
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    result = export_labels(db=db, disposition=disposition, export_format=format)
    if format.lower() == "csv":
        return Response(
            content=result,
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="auditor_dispositions.csv"'},
        )
    return result
