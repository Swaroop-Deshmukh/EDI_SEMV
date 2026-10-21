"""Pydantic schemas for data pipeline execution telemetry and run history."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PipelineRunResponse(BaseModel):
    """Execution status and metrics for an ingestion/rescoring run."""

    model_config = ConfigDict(from_attributes=True)

    run_id: UUID
    trigger_type: str = Field(..., example="scheduled")
    status: str = Field(..., example="success")
    started_at: datetime
    completed_at: Optional[datetime] = None
    duration_seconds: Optional[float] = None
    records_ingested: int = 0
    records_scored: int = 0
    anomalies_detected: int = 0
    error_message: Optional[str] = None


class TriggerPipelineRequest(BaseModel):
    """Request payload to manually trigger a pipeline execution."""

    re_score_all: bool = Field(default=False, description="Whether to re-score the entire portfolio")
    trigger_type: str = Field(default="manual", description="Trigger source descriptor")
