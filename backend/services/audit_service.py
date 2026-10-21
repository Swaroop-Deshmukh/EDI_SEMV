"""Service layer for recording and querying the append-only audit trail."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.core.logging import get_logger
from backend.db.models import AuditLog, User
from backend.schemas.audit import AuditLogResponse
from backend.schemas.common import PaginatedResponse

logger = get_logger("audit_service")


def record_audit_log(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: str,
    user_id: Optional[UUID] = None,
    changes: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> AuditLog:
    """Record an audit trail event directly into the append-only PostgreSQL table."""
    try:
        log_entry = AuditLog(
            user_id=user_id,
            action=action.upper(),
            entity_type=entity_type.lower(),
            entity_id=str(entity_id),
            changes=changes,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)
        logger.info(f"Audit log recorded: action={action} entity={entity_type}:{entity_id} user={user_id}")
        return log_entry
    except Exception as exc:
        db.rollback()
        logger.error(f"Failed to record audit log: {exc}")
        raise


def get_audit_logs(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    user_id: Optional[UUID] = None,
    action: Optional[str] = None,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
) -> PaginatedResponse[AuditLogResponse]:
    """Retrieve filtered, paginated audit logs for supervisory review."""
    query = db.query(AuditLog, User.email, User.full_name).outerjoin(User, AuditLog.user_id == User.user_id)

    if user_id:
        query = query.filter(AuditLog.user_id == user_id)
    if action:
        query = query.filter(AuditLog.action.ilike(f"%{action}%"))
    if entity_type:
        query = query.filter(AuditLog.entity_type.ilike(f"%{entity_type}%"))
    if entity_id:
        query = query.filter(AuditLog.entity_id == entity_id)
    if date_from:
        query = query.filter(AuditLog.created_at >= date_from)
    if date_to:
        query = query.filter(AuditLog.created_at <= date_to)

    total = query.with_entities(func.count(AuditLog.log_id)).scalar() or 0
    total_pages = max(1, (total + page_size - 1) // page_size)

    rows = (
        query.order_by(AuditLog.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items: List[AuditLogResponse] = []
    for log_record, user_email, user_name in rows:
        items.append(
            AuditLogResponse(
                log_id=log_record.log_id,
                user_id=log_record.user_id,
                user_email=user_email,
                user_name=user_name or "System Process",
                action=log_record.action,
                entity_type=log_record.entity_type,
                entity_id=log_record.entity_id,
                changes=log_record.changes,
                ip_address=str(log_record.ip_address) if log_record.ip_address else None,
                user_agent=log_record.user_agent,
                created_at=log_record.created_at,
            )
        )

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
