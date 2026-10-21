"""Pydantic v2 schemas package for backend request/response validation."""

from backend.schemas.common import (
    ErrorDetail,
    ErrorResponse,
    HealthResponse,
    PaginatedResponse,
    PaginationParams,
)
from backend.schemas.buyer import (
    BuyerDetail,
    BuyerListItem,
    BuyerStats,
)
from backend.schemas.investigation import (
    EvidenceCreate,
    EvidenceResponse,
    InvestigationCreate,
    InvestigationNoteCreate,
    InvestigationNoteResponse,
    InvestigationPriorityEnum,
    InvestigationResponse,
    InvestigationStatusEnum,
    InvestigationUpdate,
)
from backend.schemas.scoring import (
    FeatureDriverExplanation,
    TenderScoreRequest,
    TenderScoreResponse,
)
from backend.schemas.stats import (
    MonthlyTrendItem,
    OverviewKPIs,
    RiskBandCount,
    StatsOverviewResponse,
)
from backend.schemas.tender import (
    ItemSchema,
    MilestoneSchema,
    ScoreDriverSchema,
    TenderDetail,
    TenderListItem,
    TenderScoreSchema,
)

__all__ = [
    "ErrorDetail",
    "ErrorResponse",
    "HealthResponse",
    "PaginatedResponse",
    "PaginationParams",
    "BuyerDetail",
    "BuyerListItem",
    "BuyerStats",
    "EvidenceCreate",
    "EvidenceResponse",
    "InvestigationCreate",
    "InvestigationNoteCreate",
    "InvestigationNoteResponse",
    "InvestigationPriorityEnum",
    "InvestigationResponse",
    "InvestigationStatusEnum",
    "InvestigationUpdate",
    "FeatureDriverExplanation",
    "TenderScoreRequest",
    "TenderScoreResponse",
    "MonthlyTrendItem",
    "OverviewKPIs",
    "RiskBandCount",
    "StatsOverviewResponse",
    "ItemSchema",
    "MilestoneSchema",
    "ScoreDriverSchema",
    "TenderDetail",
    "TenderListItem",
    "TenderScoreSchema",
]
