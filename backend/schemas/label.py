"""Pydantic schemas for auditor dispositions and ground truth training labels."""

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AuditorDispositionEnum(str, Enum):
    CONFIRMED_ISSUE = "Confirmed Issue"
    FALSE_POSITIVE = "False Positive"
    NEEDS_INFO = "Needs Info"


class AuditorLabelCreate(BaseModel):
    tender_id: UUID = Field(..., description="UUID of the audited tender")
    disposition: AuditorDispositionEnum = Field(..., description="Auditor disposition assessment")
    reason: str = Field(..., min_length=5, max_length=5000, description="Mandatory factual reason for disposition")
    notes: Optional[str] = Field(default=None, max_length=10000, description="Additional auditor notes or context")
    metadata: Optional[Dict[str, Any]] = Field(default=None, description="Optional audit metadata, indicators, or tags")


class AuditorLabelResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    label_id: UUID
    tender_id: UUID
    disposition: str
    user_id: Optional[UUID] = None
    user_email: str
    who: Optional[str] = None
    reason: str
    notes: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = Field(default=None, alias="label_metadata")
    created_at: datetime


class AuditorLabelStatsResponse(BaseModel):
    total_labels: int
    confirmed_issues: int
    false_positives: int
    needs_info: int
    trainable_labels_count: int  # Confirmed Issue + False Positive
    min_required_for_retraining: int = 200
    ready_for_retraining: bool
    status_message: str


class AuditorLabelExportItem(BaseModel):
    label_id: str
    tender_id: str
    disposition: str
    who: str
    user_id: Optional[str] = None
    when: str
    reason: str
    notes: Optional[str] = None
