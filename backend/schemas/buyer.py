"""Pydantic v2 schemas for procuring entities (buyers) and aggregated risk statistics."""

from typing import Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class BuyerStats(BaseModel):
    total_tenders: int = Field(0, description="Total tenders published by this buyer")
    total_estimated_value: float = Field(0.0, description="Cumulative tender value in INR")
    avg_risk_score: float = Field(0.0, description="Average composite risk score (0-100 scale)")
    high_risk_tenders: int = Field(0, description="Number of High and Critical risk band tenders")
    critical_risk_tenders: int = Field(0, description="Number of Critical risk band tenders")


class BuyerListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    buyer_id: UUID
    buyer_name: str
    department_code: Optional[str] = None
    country: Optional[str] = "India"
    stats: BuyerStats


class BuyerDetail(BuyerListItem):
    risk_distribution: Dict[str, int] = Field(
        default_factory=dict,
        description="Counts of tenders per calibrated risk band (Low, Medium, High, Critical)",
    )
    stage_distribution: Dict[str, int] = Field(
        default_factory=dict,
        description="Counts of tenders per procurement lifecycle stage",
    )
