"""Router for auditor investigation case management, notes, and evidence."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.core.auth import get_current_user, require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.schemas.common import PaginatedResponse
from backend.schemas.investigation import (
    EvidenceCreate,
    EvidenceResponse,
    InvestigationCreate,
    InvestigationNoteCreate,
    InvestigationNoteResponse,
    InvestigationResponse,
    InvestigationStatusEnum,
    InvestigationUpdate,
)
from backend.services.audit_service import record_audit_log
from backend.services.investigation_service import (
    add_evidence,
    add_note,
    create_investigation,
    get_investigation_by_id,
    get_investigations,
    update_investigation,
)

router = APIRouter(prefix="/investigations", tags=["Investigations"])


@router.post(
    "",
    response_model=InvestigationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new investigation case",
    description="Initialize an investigation for a flagged tender notice. Action is recorded in the immutable audit log. Requires Auditor, Senior Auditor, or Admin.",
)
def create_case(
    payload: InvestigationCreate,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return create_investigation(db=db, data=payload, user_id=current_user.user_id)


@router.get(
    "",
    response_model=PaginatedResponse[InvestigationResponse],
    status_code=status.HTTP_200_OK,
    summary="List investigation cases",
    description="Retrieve paginated investigation cases with optional filtering by status, priority, or tender ID. Requires authenticated auditor role.",
)
def list_cases(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    status: Optional[str] = Query(
        default=None, description="Filter by status (Open, In Review, Escalated, Closed, etc.)"
    ),
    priority: Optional[str] = Query(default=None, description="Filter by priority (Low, Medium, High, Urgent)"),
    tender_id: Optional[UUID] = Query(default=None, description="Filter by tender UUID"),
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return get_investigations(
        db=db,
        page=page,
        page_size=page_size,
        status=status,
        priority=priority,
        tender_id=tender_id,
    )


@router.get(
    "/{investigation_id}",
    response_model=InvestigationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get investigation case details",
    description="Retrieve investigation details, assigned auditor, historical notes, and attached evidence records. Access is logged in the audit trail.",
)
def read_case(
    investigation_id: UUID,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    case = get_investigation_by_id(db=db, investigation_id=investigation_id)
    # Record read access in audit log
    record_audit_log(
        db=db,
        action="VIEW_INVESTIGATION",
        entity_type="investigation",
        entity_id=str(investigation_id),
        user_id=current_user.user_id,
    )
    return case


@router.patch(
    "/{investigation_id}",
    response_model=InvestigationResponse,
    status_code=status.HTTP_200_OK,
    summary="Update investigation status or findings",
    description="Transition investigation status (Open -> Under Review -> Escalated -> Closed). Escalation and closure require Senior Auditor or Admin per DPDPA / human-review guidelines.",
)
def update_case(
    investigation_id: UUID,
    payload: InvestigationUpdate,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    # Enforce Human-in-the-loop review policy: only Senior Auditor or Admin can escalate or close cases
    if payload.status in (InvestigationStatusEnum.ESCALATED, "Escalated"):
        if current_user.role not in (RoleEnum.SENIOR_AUDITOR.value, RoleEnum.ADMINISTRATOR.value):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": {
                        "code": "SUPERVISORY_ESCALATION_REQUIRED",
                        "message": "Forbidden: Formal case escalation requires supervisory approval by a Senior Auditor or Administrator per human-review protocol.",
                    }
                },
            )

    if payload.status in (InvestigationStatusEnum.CLOSED, "Closed"):
        if current_user.role not in (RoleEnum.SENIOR_AUDITOR.value, RoleEnum.ADMINISTRATOR.value):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": {
                        "code": "SUPERVISORY_CLOSURE_REQUIRED",
                        "message": "Forbidden: Case resolution or closure requires authorization by a Senior Auditor or Administrator.",
                    }
                },
            )

    return update_investigation(
        db=db,
        investigation_id=investigation_id,
        data=payload,
        user_id=current_user.user_id,
    )


@router.post(
    "/{investigation_id}/notes",
    response_model=InvestigationNoteResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add note to investigation case",
    description="Attach an auditor observation or interview finding to an investigation case. Action is logged to the audit log.",
)
def add_case_note(
    investigation_id: UUID,
    payload: InvestigationNoteCreate,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return add_note(
        db=db,
        investigation_id=investigation_id,
        data=payload,
        user_id=current_user.user_id,
    )


@router.post(
    "/{investigation_id}/evidence",
    response_model=EvidenceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Attach evidence metadata to investigation case",
    description="Record supporting document or forensic evidence metadata for an investigation. Validates file size and MIME type restrictions.",
)
def add_case_evidence(
    investigation_id: UUID,
    payload: EvidenceCreate,
    current_user: CurrentUser = Depends(
        require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
    ),
    db: Session = Depends(get_db),
):
    return add_evidence(
        db=db,
        investigation_id=investigation_id,
        data=payload,
        user_id=current_user.user_id,
    )
