"""Pydantic v2 schemas for real-time single tender risk scoring."""

from typing import List, Optional

from pydantic import BaseModel, Field


class FeatureDriverExplanation(BaseModel):
    feature: str = Field(..., example="submission_window_days_imputed")
    feature_name: str = Field(..., example="Bidding Window Duration (Imputed)")
    direction: str = Field(..., example="increases_anomaly_risk")
    magnitude: float = Field(..., example=0.2882)
    rank: int = Field(..., example=1)


class TenderScoreRequest(BaseModel):
    title: Optional[str] = Field("Procurement of Works", example="Construction of Bridge on River Barak")
    category: str = Field("Works", example="Works", description="Goods, Services, or Works")
    procurement_method: str = Field("Open Tender", example="Open Tender")
    estimated_value: Optional[float] = Field(25000000.0, ge=0.0, example=25000000.0, description="Value in INR")
    number_of_tenderers: Optional[int] = Field(1, ge=0, example=1, description="Number of bids received")
    submission_window_days: Optional[float] = Field(
        3.0, ge=0.0, example=3.0, description="Days between notice and bid deadline"
    )
    duration_days: Optional[int] = Field(90, ge=1, example=90, description="Contract duration period in days")
    date_inversion_flag: Optional[int] = Field(0, ge=0, le=1, example=0, description="1 if published after bid opening")
    is_published_weekend: Optional[int] = Field(
        0, ge=0, le=1, example=0, description="1 if published on Saturday or Sunday"
    )
    stage: Optional[str] = Field("AOC", example="AOC", description="Tender lifecycle stage")


class TenderScoreResponse(BaseModel):
    risk_score: float = Field(..., example=74.5, description="Composite risk score (0-100 scale)")
    risk_band: str = Field(..., example="High", description="Calibrated risk band (Low, Medium, High, Critical)")
    model_version: str = Field(..., example="1.0.0")

    # Component Breakdown
    score_ml_component: float = Field(..., example=68.2)
    score_competition_component: float = Field(..., example=85.0)
    score_timing_component: float = Field(..., example=70.0)
    score_forensic_component: float = Field(..., example=45.0)

    # Human-readable insights
    red_flags: str = Field(..., example="SINGLE_BIDDER, ABNORMALLY_SHORT_WINDOW")
    audit_explanation: str = Field(
        ...,
        example="Primary model risk indicators: Bidding Window Duration (Imputed), Number of Competing Tenderers.",
    )
    top_drivers: List[FeatureDriverExplanation] = Field(default_factory=list)
