"""Router for querying the system-wide security and access audit log."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.core.auth import get_current_user, require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.schemas.audit import AuditLogResponse
from backend.schemas.common import PaginatedResponse
from backend.services.audit_service import get_audit_logs

router = APIRouter(prefix="/audit-log", tags=["Audit Log & Access Tracing"])


@router.get(
    "",
    response_model=PaginatedResponse[AuditLogResponse],
    status_code=status.HTTP_200_OK,
    summary="Query immutable system audit log",
    description="Retrieve paginated, filtered audit trail events. Restricted strictly to Administrator and Senior Auditor roles.",
)
def list_audit_logs(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    user_id: Optional[UUID] = Query(default=None, description="Filter by user UUID"),
    action: Optional[str] = Query(default=None, description="Filter by action (e.g. CREATE, UPDATE, LOGIN, VIEW)"),
    entity_type: Optional[str] = Query(default=None, description="Filter by entity type (tender, investigation, etc.)"),
    entity_id: Optional[str] = Query(default=None, description="Filter by entity ID"),
    date_from: Optional[datetime] = Query(default=None, description="Filter events on or after this timestamp"),
    date_to: Optional[datetime] = Query(default=None, description="Filter events on or before this timestamp"),
    current_user: CurrentUser = Depends(require_role(RoleEnum.ADMINISTRATOR, RoleEnum.SENIOR_AUDITOR)),
    db: Session = Depends(get_db),
):
    return get_audit_logs(
        db=db,
        page=page,
        page_size=page_size,
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        date_from=date_from,
        date_to=date_to,
    )
