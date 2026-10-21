"""Router for auditor investigation case management, notes, and evidence."""

from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.db.session import get_db
from backend.schemas.common import PaginatedResponse
from backend.schemas.investigation import (
    EvidenceCreate,
    EvidenceResponse,
    InvestigationCreate,
    InvestigationNoteCreate,
    InvestigationNoteResponse,
    InvestigationResponse,
    InvestigationUpdate,
)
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
    description="Initialize an investigation for a flagged tender notice. Action is recorded in the immutable audit log.",
)
def create_case(
    payload: InvestigationCreate,
    db: Session = Depends(get_db),
):
    return create_investigation(db=db, data=payload)


@router.get(
    "",
    response_model=PaginatedResponse[InvestigationResponse],
    status_code=status.HTTP_200_OK,
    summary="List investigation cases",
    description="Retrieve paginated investigation cases with optional filtering by status, priority, or tender ID.",
)
def list_cases(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    status: Optional[str] = Query(default=None, description="Filter by status (Open, In Review, Escalated, Closed, etc.)"),
    priority: Optional[str] = Query(default=None, description="Filter by priority (Low, Medium, High, Urgent)"),
    tender_id: Optional[UUID] = Query(default=None, description="Filter by tender UUID"),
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
    description="Retrieve investigation details, assigned auditor, historical notes, and attached evidence records.",
)
def read_case(
    investigation_id: UUID,
    db: Session = Depends(get_db),
):
    return get_investigation_by_id(db=db, investigation_id=investigation_id)


@router.patch(
    "/{investigation_id}",
    response_model=InvestigationResponse,
    status_code=status.HTTP_200_OK,
    summary="Update investigation status or findings",
    description="Transition investigation status (Open -> Under Review -> Escalated -> Closed). Action is logged to the immutable audit log.",
)
def update_case(
    investigation_id: UUID,
    payload: InvestigationUpdate,
    db: Session = Depends(get_db),
):
    return update_investigation(db=db, investigation_id=investigation_id, data=payload)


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
    db: Session = Depends(get_db),
):
    return add_note(db=db, investigation_id=investigation_id, data=payload)


@router.post(
    "/{investigation_id}/evidence",
    response_model=EvidenceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Attach evidence metadata to investigation case",
    description="Record supporting document or forensic evidence metadata for an investigation. Action is logged to the audit log.",
)
def add_case_evidence(
    investigation_id: UUID,
    payload: EvidenceCreate,
    db: Session = Depends(get_db),
):
    return add_evidence(db=db, investigation_id=investigation_id, data=payload)
