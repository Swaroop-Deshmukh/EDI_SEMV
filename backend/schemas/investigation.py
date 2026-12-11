"""Pydantic v2 schemas for auditor investigation workflows, notes, and evidence."""

from datetime import datetime
from enum import Enum
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class InvestigationStatusEnum(str, Enum):
    OPEN = "Open"
    UNDER_REVIEW = "Under Review"
    IN_REVIEW = "In Review"
    UNDER_INVESTIGATION = "Under Investigation"
    RESOLVED_FALSE_POSITIVE = "Resolved - False Positive"
    RESOLVED_ACTION_TAKEN = "Resolved - Action Taken"
    ESCALATED = "Escalated"
    CLOSED = "Closed"


class InvestigationPriorityEnum(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    URGENT = "Urgent"


class InvestigationNoteCreate(BaseModel):
    note_text: str = Field(..., min_length=1, example="Initiated secondary review of submission timestamp.")
    author_id: Optional[UUID] = None


class InvestigationNoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    note_id: UUID
    investigation_id: UUID
    author_id: Optional[UUID] = None
    note_text: str
    created_at: datetime
    updated_at: datetime


class EvidenceCreate(BaseModel):
    file_name: str = Field(..., example="prebid_minutes_extracted.pdf")
    file_path: str = Field(..., example="/uploads/evidence/prebid_minutes.pdf")
    file_size_bytes: Optional[int] = Field(None, example=245000)
    mime_type: Optional[str] = Field("application/pdf", example="application/pdf")
    description: Optional[str] = Field(None, example="Extracted minutes of the pre-bid meeting")
    uploaded_by: Optional[UUID] = None


class EvidenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    evidence_id: UUID
    investigation_id: UUID
    file_name: str
    file_path: str
    file_size_bytes: Optional[int] = None
    mime_type: Optional[str] = None
    description: Optional[str] = None
    uploaded_by: Optional[UUID] = None
    created_at: datetime


class InvestigationCreate(BaseModel):
    tender_id: UUID = Field(..., description="UUID of tender to investigate")
    title: str = Field(
        ..., min_length=3, max_length=255, example="Review of compressed submission window and single bidder pattern"
    )
    priority: InvestigationPriorityEnum = Field(default=InvestigationPriorityEnum.MEDIUM)
    summary: Optional[str] = Field(
        None, example="Automated risk score 72.5 flagged for compressed 2-day submission window."
    )
    assigned_to: Optional[UUID] = None
    opened_by: Optional[UUID] = None


class InvestigationUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    status: Optional[InvestigationStatusEnum] = None
    priority: Optional[InvestigationPriorityEnum] = None
    assigned_to: Optional[UUID] = None
    summary: Optional[str] = None
    finding_summary: Optional[str] = None


class InvestigationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    investigation_id: UUID
    tender_id: UUID
    title: str
    status: InvestigationStatusEnum
    priority: InvestigationPriorityEnum
    assigned_to: Optional[UUID] = None
    opened_by: Optional[UUID] = None
    summary: Optional[str] = None
    finding_summary: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    # Linked tender context for consistent scoring and display across pages
    tender_ocid: Optional[str] = None
    tender_title: Optional[str] = None
    buyer_name: Optional[str] = None
    estimated_value: Optional[float] = None
    risk_score: Optional[float] = None
    risk_band: Optional[str] = None

    notes: List[InvestigationNoteResponse] = []
    evidence: List[EvidenceResponse] = []
