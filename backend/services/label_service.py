"""Service layer for recording, managing, and exporting auditor dispositions and labels."""

import csv
import io
from typing import Any, Dict, List, Optional, Tuple, Union
from uuid import UUID, uuid4

from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from backend.db.models import AuditorLabel, Tender
from backend.schemas.common import PaginatedResponse
from backend.schemas.label import (
    AuditorLabelCreate,
    AuditorLabelResponse,
    AuditorLabelStatsResponse,
)
from backend.services.audit_service import record_audit_log


def create_label(
    db: Session,
    data: AuditorLabelCreate,
    user_id: Optional[UUID],
    user_email: str,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> AuditorLabelResponse:
    """Store an auditor disposition label in the append-only table and audit log."""
    # Verify tender exists
    tender = db.query(Tender.tender_id).filter(Tender.tender_id == data.tender_id).first()
    if not tender:
        raise ValueError(f"Tender with ID {data.tender_id} does not exist.")

    label_obj = AuditorLabel(
        label_id=uuid4(),
        tender_id=data.tender_id,
        disposition=data.disposition.value,
        user_id=user_id,
        user_email=user_email,
        reason=data.reason.strip(),
        notes=data.notes.strip() if data.notes else None,
        label_metadata=data.metadata,
    )
    db.add(label_obj)
    db.commit()
    db.refresh(label_obj)

    # Record action in append-only system audit log
    record_audit_log(
        db=db,
        user_id=user_id,
        action="CREATE_AUDITOR_DISPOSITION",
        entity_type="auditor_label",
        entity_id=str(label_obj.label_id),
        changes={
            "tender_id": str(data.tender_id),
            "disposition": data.disposition.value,
            "who": user_email,
            "reason": data.reason,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )

    resp = AuditorLabelResponse.model_validate(label_obj)
    resp.who = label_obj.user_email
    return resp


def get_labels(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    disposition: Optional[str] = None,
    tender_id: Optional[UUID] = None,
) -> PaginatedResponse[AuditorLabelResponse]:
    """Retrieve paginated auditor labels."""
    query = db.query(AuditorLabel)

    if disposition:
        query = query.filter(AuditorLabel.disposition == disposition)
    if tender_id:
        query = query.filter(AuditorLabel.tender_id == tender_id)

    total = query.count()
    items = query.order_by(desc(AuditorLabel.created_at)).offset((page - 1) * page_size).limit(page_size).all()

    pydantic_items = []
    for item in items:
        p_item = AuditorLabelResponse.model_validate(item)
        p_item.who = item.user_email
        pydantic_items.append(p_item)
    return PaginatedResponse.create(items=pydantic_items, total=total, page=page, page_size=page_size)


def get_label_stats(db: Session) -> AuditorLabelStatsResponse:
    """Compute aggregate counts of auditor dispositions and evaluate retraining readiness."""
    counts = (
        db.query(AuditorLabel.disposition, func.count(AuditorLabel.label_id)).group_by(AuditorLabel.disposition).all()
    )
    counts_map = {disp: cnt for disp, cnt in counts}

    confirmed = counts_map.get("Confirmed Issue", 0)
    false_positives = counts_map.get("False Positive", 0)
    needs_info = counts_map.get("Needs Info", 0)
    total = sum(counts_map.values())
    trainable = confirmed + false_positives

    ready = trainable >= 200
    if ready:
        msg = f"Ready for retraining: {trainable} ground-truth verified cases available (threshold >= 200 reached)."
    else:
        msg = (
            f"Dormant retraining pipeline: {trainable}/200 verified labels acquired "
            f"({200 - trainable} more required to activate supervised model comparison)."
        )

    return AuditorLabelStatsResponse(
        total_labels=total,
        confirmed_issues=confirmed,
        false_positives=false_positives,
        needs_info=needs_info,
        trainable_labels_count=trainable,
        min_required_for_retraining=200,
        ready_for_retraining=ready,
        status_message=msg,
    )


def export_labels(
    db: Session,
    disposition: Optional[str] = None,
    export_format: str = "json",
) -> Union[List[Dict[str, Any]], str]:
    """Export auditor dispositions with who, when, and reason in JSON or CSV format."""
    query = db.query(AuditorLabel).order_by(desc(AuditorLabel.created_at))

    if disposition:
        query = query.filter(AuditorLabel.disposition == disposition)

    labels = query.all()

    export_records: List[Dict[str, Any]] = []
    for lb in labels:
        export_records.append(
            {
                "label_id": str(lb.label_id),
                "tender_id": str(lb.tender_id),
                "disposition": lb.disposition,
                "who": lb.user_email,
                "user_id": str(lb.user_id) if lb.user_id else None,
                "when": lb.created_at.isoformat() if lb.created_at else "",
                "reason": lb.reason,
                "notes": lb.notes or "",
            }
        )

    if export_format.lower() == "csv":
        output = io.StringIO()
        fieldnames = ["label_id", "tender_id", "disposition", "who", "user_id", "when", "reason", "notes"]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(export_records)
        return output.getvalue()

    return export_records
