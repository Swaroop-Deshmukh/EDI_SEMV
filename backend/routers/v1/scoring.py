from fastapi import APIRouter, Depends, status

from backend.core.auth import require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.schemas.scoring import TenderScoreRequest, TenderScoreResponse
from backend.services.scoring_service import score_single_tender

router = APIRouter(prefix="/scoring", tags=["Scoring"])


@router.post(
    "/score",
    response_model=TenderScoreResponse,
    status_code=status.HTTP_200_OK,
    summary="Score a single new tender notice",
    description="Evaluate a tender against the trained Isolation Forest model and composite rules engine. Returns composite risk score, calibrated risk band, plain-language audit explanation, and top 3 SHAP drivers. Restricted to Senior Auditor and Administrator.",
)
def score_tender(
    payload: TenderScoreRequest,
    current_user: CurrentUser = Depends(require_role(RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)),
):
    return score_single_tender(payload)
