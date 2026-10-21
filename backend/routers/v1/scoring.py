"""Router for real-time single tender risk scoring and SHAP explainability."""

from fastapi import APIRouter, status

from backend.schemas.scoring import TenderScoreRequest, TenderScoreResponse
from backend.services.scoring_service import score_single_tender

router = APIRouter(prefix="/scoring", tags=["Scoring"])


@router.post(
    "/score",
    response_model=TenderScoreResponse,
    status_code=status.HTTP_200_OK,
    summary="Score a single new tender notice",
    description="Evaluate a tender against the trained Isolation Forest model and composite rules engine. Returns composite risk score, calibrated risk band, plain-language audit explanation, and top 3 SHAP drivers.",
)
def score_tender(payload: TenderScoreRequest):
    return score_single_tender(payload)
