"""Pydantic v2 schemas for high-level procurement KPIs and portfolio risk overview."""

from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class RiskBandCount(BaseModel):
    band: str = Field(..., example="High")
    count: int = Field(..., example=117)
    percentage: float = Field(..., example=0.34)


class OverviewKPIs(BaseModel):
    total_tenders: int = Field(..., example=34232)
    total_volume_inr: float = Field(..., example=1020000000000.0)
    total_estimated_value: Optional[float] = Field(None, example=1020000000000.0)
    flagged_tenders_count: int = Field(..., example=5415)
    high_risk_count: int = Field(..., example=117)
    critical_risk_count: int = Field(..., example=1)
    avg_risk_score: float = Field(..., example=14.85)


class MonthlyTrendItem(BaseModel):
    period: str = Field(..., example="2021-03")
    month: Optional[str] = Field(None, example="2021-03")
    tender_count: int = Field(..., example=1420)
    total_value_inr: float = Field(..., example=4500000000.0)
    total_value: Optional[float] = Field(None, example=4500000000.0)
    mean_risk_score: float = Field(..., example=15.2)
    avg_risk_score: Optional[float] = Field(None, example=15.2)


class StatsOverviewResponse(BaseModel):
    kpis: OverviewKPIs
    risk_distribution: List[RiskBandCount]
    trends: List[MonthlyTrendItem]
