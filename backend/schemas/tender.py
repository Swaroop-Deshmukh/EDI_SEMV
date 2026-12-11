"""Pydantic v2 schemas for tender entities, filtering, and detail responses."""

from datetime import date, datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ScoreDriverSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    driver_id: Optional[UUID] = None
    feature: str = Field(..., example="submission_window_days_imputed")
    direction: str = Field(..., example="increases_anomaly_risk")
    magnitude: float = Field(..., example=0.2882)
    rank: int = Field(..., example=1)
    feature_name: Optional[str] = Field(None, example="Bidding Window Duration (Imputed)")


class ItemSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    item_id: UUID
    description: str = Field(..., example="Civil Works")
    category: Optional[str] = Field(None, example="Works")
    unit_price: Optional[float] = None
    quantity: Optional[float] = None


class MilestoneSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    milestone_id: UUID
    code: Optional[str] = Field(None, example="PreBid Meeting Date")
    type: Optional[str] = Field(None, example="assessment")
    title: Optional[str] = Field(None, example="Price Bid Opening Date")
    due_date: Optional[date] = None


class TenderScoreSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    score_id: Optional[UUID] = None
    risk_score: float = Field(..., example=42.5)
    risk_band: str = Field(..., example="Medium")
    model_version: str = Field(..., example="1.0.0")
    scored_at: Optional[datetime] = None
    score_ml_component: Optional[float] = None
    score_competition_component: Optional[float] = None
    score_timing_component: Optional[float] = None
    score_forensic_component: Optional[float] = None
    red_flags: Optional[str] = None
    audit_explanation: Optional[str] = None


class TenderListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tender_id: UUID
    ocid: str
    source_tender_id: str
    title: Optional[str] = None
    buyer_id: UUID
    buyer_name: Optional[str] = None
    stage: Optional[str] = "Unknown"
    category: Optional[str] = None
    procurement_method: Optional[str] = "Unknown"
    estimated_value: Optional[float] = None
    number_of_tenderers: Optional[int] = None
    date_published: Optional[datetime] = None
    risk_score: Optional[float] = None
    risk_band: Optional[str] = None
    red_flags: Optional[str] = None


class RiskCheckItem(BaseModel):
    key: str
    name: str
    status: str = Field(..., pattern="^(Flagged|No Flag|Insufficient Data)$")
    evidence: str
    metric: Optional[str] = None


class TenderDetail(TenderListItem):
    description: Optional[str] = None
    contract_type: Optional[str] = "Other"
    fiscal_year: Optional[str] = None
    payment_mode: Optional[str] = None
    external_reference: Optional[str] = None
    duration_days: Optional[int] = None
    allow_two_stage: Optional[bool] = False
    allow_preferential: Optional[bool] = False
    multi_currency: Optional[bool] = False
    bid_opening_date: Optional[datetime] = None
    submission_method: Optional[str] = None
    source_file: Optional[str] = None
    created_at: Optional[datetime] = None

    # Enriched relationships
    score: Optional[TenderScoreSchema] = None
    drivers: List[ScoreDriverSchema] = []
    items: List[ItemSchema] = []
    milestones: List[MilestoneSchema] = []
    risk_checks: List[RiskCheckItem] = []
    peer_percentile: Optional[float] = None
    active_case_id: Optional[UUID] = None
