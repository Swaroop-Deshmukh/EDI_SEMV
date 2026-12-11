"""Router for document upload, OCR extraction, and invoice risk checks."""

import base64
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.core.auth import require_role
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.services.document_service import analyze_uploaded_document, get_ocr_benchmark_samples

router = APIRouter(prefix="/documents", tags=["Document Analysis & OCR"])

_AUDIT_ROLES = (RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
MAX_UPLOAD_BYTES = 10 * 1024 * 1024


class DocumentAnalyzeRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_base64: str = Field(..., min_length=1)
    tender_id: Optional[UUID] = None


@router.post(
    "/analyze",
    status_code=status.HTTP_200_OK,
    summary="Analyze an uploaded procurement document (PDF, image, or CSV)",
    description="Extracts text and fields via Tesseract OCR / PDF text parser / CSV parser and runs document risk checks.",
)
def analyze_document(
    payload: DocumentAnalyzeRequest,
    current_user: CurrentUser = Depends(require_role(*_AUDIT_ROLES)),
    db: Session = Depends(get_db),
):
    raw_b64 = payload.content_base64.split(",", 1)[-1]
    try:
        raw_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid base64 payload: {exc}") from exc

    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="File exceeds 10 MB limit.")

    return analyze_uploaded_document(
        db=db,
        filename=payload.filename,
        raw_bytes=raw_bytes,
        tender_id=payload.tender_id,
    )


@router.get(
    "/samples",
    status_code=status.HTTP_200_OK,
    summary="Get precomputed OCR evaluation benchmark and sample invoices",
)
def read_ocr_samples(
    limit: int = Query(default=15, ge=1, le=100),
    current_user: CurrentUser = Depends(require_role(*_AUDIT_ROLES)),
):
    return get_ocr_benchmark_samples(limit=limit)
