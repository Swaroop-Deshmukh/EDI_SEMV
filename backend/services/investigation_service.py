"""Auditor investigation case management service with immutable audit trail logging."""

from typing import List, Optional
from uuid import UUID

from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload

from backend.core.errors import BadRequestError, NotFoundError
from backend.db.models import AuditLog, Evidence, Investigation, InvestigationNote, Tender
from backend.schemas.common import PaginatedResponse
from backend.schemas.investigation import (
    EvidenceCreate,
    EvidenceResponse,
    InvestigationCreate,
    InvestigationNoteCreate,
    InvestigationNoteResponse,
    InvestigationPriorityEnum,
    InvestigationResponse,
    InvestigationStatusEnum,
    InvestigationUpdate,
)


def log_audit_action(
    db: Session,
    action: str,
    entity_id: str,
    entity_type: str = "investigation",
    user_id: Optional[UUID] = None,
    changes: Optional[dict] = None,
) -> None:
    """Helper to append an immutable audit log record."""
    audit_entry = AuditLog(
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        user_id=user_id,
        changes=changes,
    )
    db.add(audit_entry)


def create_investigation(
    db: Session,
    data: InvestigationCreate,
    user_id: Optional[UUID] = None,
) -> InvestigationResponse:
    """Create a new investigation case for a flagged tender and record audit trail."""
    tender = db.query(Tender).filter(Tender.tender_id == data.tender_id).first()
    if not tender:
        raise NotFoundError(f"Tender with ID '{data.tender_id}' not found")

    opened_by_user = user_id or data.opened_by

    investigation = Investigation(
        tender_id=data.tender_id,
        title=data.title,
        priority=data.priority.value,
        status=InvestigationStatusEnum.OPEN.value,
        assigned_to=data.assigned_to,
        opened_by=opened_by_user,
        summary=data.summary,
    )
    db.add(investigation)
    db.flush()  # Obtain investigation_id

    # Append to immutable audit log
    log_audit_action(
        db=db,
        action="INVESTIGATION_CREATED",
        entity_id=str(investigation.investigation_id),
        user_id=opened_by_user,
        changes={
            "tender_id": str(data.tender_id),
            "title": data.title,
            "priority": data.priority.value,
            "status": InvestigationStatusEnum.OPEN.value,
        },
    )

    db.commit()
    db.refresh(investigation)
    return get_investigation_by_id(db, investigation.investigation_id)


def get_investigations(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    tender_id: Optional[UUID] = None,
) -> PaginatedResponse[InvestigationResponse]:
    """Retrieve filtered, paginated list of auditor investigations."""
    query = db.query(Investigation).options(
        joinedload(Investigation.notes),
        joinedload(Investigation.evidence),
        joinedload(Investigation.tender).joinedload(Tender.buyer),
        joinedload(Investigation.tender).joinedload(Tender.score),
    )

    if status:
        query = query.filter(Investigation.status == status)

    if priority:
        query = query.filter(Investigation.priority == priority)

    if tender_id:
        query = query.filter(Investigation.tender_id == tender_id)

    total = query.count()
    offset = (page - 1) * page_size
    investigations = query.order_by(desc(Investigation.created_at)).offset(offset).limit(page_size).all()

    items = [
        InvestigationResponse(
            investigation_id=inv.investigation_id,
            tender_id=inv.tender_id,
            title=inv.title,
            status=InvestigationStatusEnum(inv.status),
            priority=InvestigationPriorityEnum(inv.priority),
            assigned_to=inv.assigned_to,
            opened_by=inv.opened_by,
            summary=inv.summary,
            finding_summary=inv.finding_summary,
            created_at=inv.created_at,
            updated_at=inv.updated_at,
            tender_ocid=inv.tender.ocid if inv.tender else None,
            tender_title=inv.tender.title if inv.tender else None,
            buyer_name=inv.tender.buyer.buyer_name if inv.tender and inv.tender.buyer else None,
            estimated_value=float(inv.tender.estimated_value)
            if inv.tender and inv.tender.estimated_value is not None
            else None,
            risk_score=float(inv.tender.score.risk_score)
            if inv.tender and inv.tender.score and inv.tender.score.risk_score is not None
            else None,
            risk_band=inv.tender.score.risk_band if inv.tender and inv.tender.score else None,
            notes=[InvestigationNoteResponse.model_validate(n) for n in inv.notes],
            evidence=[EvidenceResponse.model_validate(e) for e in inv.evidence],
        )
        for inv in investigations
    ]

    return PaginatedResponse.create(items=items, total=total, page=page, page_size=page_size)


def get_investigation_by_id(db: Session, investigation_id: UUID) -> InvestigationResponse:
    """Retrieve a single investigation case with full notes and evidence history."""
    inv = (
        db.query(Investigation)
        .options(
            joinedload(Investigation.notes),
            joinedload(Investigation.evidence),
            joinedload(Investigation.tender).joinedload(Tender.buyer),
            joinedload(Investigation.tender).joinedload(Tender.score),
        )
        .filter(Investigation.investigation_id == investigation_id)
        .first()
    )

    if not inv:
        raise NotFoundError(f"Investigation with ID '{investigation_id}' not found")

    return InvestigationResponse(
        investigation_id=inv.investigation_id,
        tender_id=inv.tender_id,
        title=inv.title,
        status=InvestigationStatusEnum(inv.status),
        priority=InvestigationPriorityEnum(inv.priority),
        assigned_to=inv.assigned_to,
        opened_by=inv.opened_by,
        summary=inv.summary,
        finding_summary=inv.finding_summary,
        created_at=inv.created_at,
        updated_at=inv.updated_at,
        tender_ocid=inv.tender.ocid if inv.tender else None,
        tender_title=inv.tender.title if inv.tender else None,
        buyer_name=inv.tender.buyer.buyer_name if inv.tender and inv.tender.buyer else None,
        estimated_value=float(inv.tender.estimated_value)
        if inv.tender and inv.tender.estimated_value is not None
        else None,
        risk_score=float(inv.tender.score.risk_score)
        if inv.tender and inv.tender.score and inv.tender.score.risk_score is not None
        else None,
        risk_band=inv.tender.score.risk_band if inv.tender and inv.tender.score else None,
        notes=[InvestigationNoteResponse.model_validate(n) for n in inv.notes],
        evidence=[EvidenceResponse.model_validate(e) for e in inv.evidence],
    )


def update_investigation(
    db: Session,
    investigation_id: UUID,
    data: InvestigationUpdate,
    user_id: Optional[UUID] = None,
) -> InvestigationResponse:
    """Update investigation details or transition status with audit log recording."""
    inv = db.query(Investigation).filter(Investigation.investigation_id == investigation_id).first()
    if not inv:
        raise NotFoundError(f"Investigation with ID '{investigation_id}' not found")

    changes = {}
    if data.title is not None and data.title != inv.title:
        changes["title"] = {"old": inv.title, "new": data.title}
        inv.title = data.title

    if data.status is not None and data.status.value != inv.status:
        changes["status"] = {"old": inv.status, "new": data.status.value}
        inv.status = data.status.value

    if data.priority is not None and data.priority.value != inv.priority:
        changes["priority"] = {"old": inv.priority, "new": data.priority.value}
        inv.priority = data.priority.value

    if data.assigned_to is not None and data.assigned_to != inv.assigned_to:
        changes["assigned_to"] = {
            "old": str(inv.assigned_to) if inv.assigned_to else None,
            "new": str(data.assigned_to),
        }
        inv.assigned_to = data.assigned_to

    if data.summary is not None and data.summary != inv.summary:
        changes["summary"] = {"old": inv.summary, "new": data.summary}
        inv.summary = data.summary

    if data.finding_summary is not None and data.finding_summary != inv.finding_summary:
        changes["finding_summary"] = {"old": inv.finding_summary, "new": data.finding_summary}
        inv.finding_summary = data.finding_summary

    if changes:
        action = "INVESTIGATION_STATUS_CHANGED" if "status" in changes else "INVESTIGATION_UPDATED"
        log_audit_action(
            db=db,
            action=action,
            entity_id=str(investigation_id),
            user_id=user_id,
            changes=changes,
        )

    db.commit()
    return get_investigation_by_id(db, investigation_id)


def add_note(
    db: Session,
    investigation_id: UUID,
    data: InvestigationNoteCreate,
    user_id: Optional[UUID] = None,
) -> InvestigationNoteResponse:
    """Attach an auditor note to an existing investigation case."""
    inv = db.query(Investigation).filter(Investigation.investigation_id == investigation_id).first()
    if not inv:
        raise NotFoundError(f"Investigation with ID '{investigation_id}' not found")

    author_user_id = user_id or data.author_id

    note = InvestigationNote(
        investigation_id=investigation_id,
        note_text=data.note_text,
        author_id=author_user_id,
    )
    db.add(note)
    db.flush()

    log_audit_action(
        db=db,
        action="INVESTIGATION_NOTE_ADDED",
        entity_id=str(investigation_id),
        user_id=author_user_id,
        changes={"note_id": str(note.note_id), "snippet": data.note_text[:100]},
    )

    db.commit()
    db.refresh(note)
    return InvestigationNoteResponse.model_validate(note)


def add_evidence(
    db: Session,
    investigation_id: UUID,
    data: EvidenceCreate,
    user_id: Optional[UUID] = None,
) -> EvidenceResponse:
    """Attach an evidence record to an ongoing investigation case with file constraints."""
    from backend.core.config import settings

    inv = db.query(Investigation).filter(Investigation.investigation_id == investigation_id).first()
    if not inv:
        raise NotFoundError(f"Investigation with ID '{investigation_id}' not found")

    # Security check: validate file size limits
    if data.file_size_bytes and data.file_size_bytes > settings.MAX_EVIDENCE_FILE_SIZE_BYTES:
        raise BadRequestError(
            f"Evidence file size exceeds statutory limit of {settings.MAX_EVIDENCE_FILE_SIZE_BYTES // (1024 * 1024)}MB"
        )

    # Security check: validate MIME type whitelist
    if data.mime_type and data.mime_type not in settings.ALLOWED_EVIDENCE_MIME_TYPES:
        raise BadRequestError(
            f"MIME type '{data.mime_type}' not permitted. Allowed types: {settings.ALLOWED_EVIDENCE_MIME_TYPES}"
        )

    uploader_user_id = user_id or data.uploaded_by

    evidence = Evidence(
        investigation_id=investigation_id,
        file_name=data.file_name,
        file_path=data.file_path,
        file_size_bytes=data.file_size_bytes,
        mime_type=data.mime_type,
        description=data.description,
        uploaded_by=uploader_user_id,
    )
    db.add(evidence)
    db.flush()

    log_audit_action(
        db=db,
        action="INVESTIGATION_EVIDENCE_ATTACHED",
        entity_id=str(investigation_id),
        user_id=uploader_user_id,
        changes={"evidence_id": str(evidence.evidence_id), "file_name": data.file_name},
    )

    db.commit()
    db.refresh(evidence)
    return EvidenceResponse.model_validate(evidence)
