"""Pydantic schemas for immutable security audit logging and access tracing."""

from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AuditLogResponse(BaseModel):
    """Immutable audit trail record."""

    model_config = ConfigDict(from_attributes=True)

    log_id: UUID
    user_id: Optional[UUID] = None
    user_email: Optional[str] = None
    user_name: Optional[str] = None
    action: str = Field(..., example="CREATE_INVESTIGATION")
    entity_type: str = Field(..., example="investigation")
    entity_id: str = Field(..., example="inv-12345")
    changes: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    created_at: datetime


class AuditLogCreate(BaseModel):
    """Internal model for capturing audit events."""

    user_id: Optional[UUID] = None
    action: str
    entity_type: str
    entity_id: str
    changes: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
