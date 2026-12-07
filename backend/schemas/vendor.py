"""Pydantic v2 schemas for the vendor (supplier) registry built from contract awards."""

from datetime import date
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class VendorStats(BaseModel):
    total_awards: int = Field(0, description="Number of contract awards won")
    total_award_value_inr: float = Field(0.0, description="Sum of award amounts converted to INR")
    linked_tenders: int = Field(0, description="Awards linked to a tender in the Assam notice data")
    first_award_date: Optional[date] = None
    last_award_date: Optional[date] = None


class VendorListItem(BaseModel):
    vendor_id: UUID
    vendor_name: str = Field(..., description="Normalized name used for entity resolution")
    raw_name: str = Field(..., description="Name as it appears in the source award record")
    country: Optional[str] = None
    city: Optional[str] = None
    source: str
    match_confidence: float = Field(1.0, description="Confidence of the name normalization (0-1)")
    stats: VendorStats


class VendorAward(BaseModel):
    award_id: UUID
    award_reference: Optional[str] = None
    contract_description: Optional[str] = None
    award_date: Optional[date] = None
    award_amount: float
    currency: str
    award_amount_inr: Optional[float] = None
    tender_id: Optional[UUID] = None
    tender_title: Optional[str] = None
    match_type: Optional[str] = None
    match_score: Optional[float] = None


class VendorDetail(VendorListItem):
    tax_id: Optional[str] = Field(None, description="Tax identifier; masked for roles below senior auditor")
    address: Optional[str] = None
    awards: List[VendorAward] = Field(default_factory=list, description="Most recent awards, newest first")
    awards_truncated: bool = Field(False, description="True when more awards exist than are listed")
