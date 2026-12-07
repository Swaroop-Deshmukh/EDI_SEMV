"""Router for the vendor (supplier) registry built from contract awards."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from backend.core.auth import require_role
from backend.core.masking import mask_gstin
from backend.core.rbac import CurrentUser, RoleEnum
from backend.db.session import get_db
from backend.schemas.common import PaginatedResponse
from backend.schemas.vendor import VendorDetail, VendorListItem
from backend.services.vendor_service import get_vendor_by_id, get_vendors

router = APIRouter(prefix="/vendors", tags=["Vendors"])

_AUDIT_ROLES = (RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR, RoleEnum.ADMINISTRATOR)
_UNMASKED_ROLES = {RoleEnum.SENIOR_AUDITOR.value, RoleEnum.ADMINISTRATOR.value}


@router.get(
    "",
    response_model=PaginatedResponse[VendorListItem],
    status_code=status.HTTP_200_OK,
    summary="List vendors with award statistics",
    description="Paginated supplier registry with award counts, total awarded value (INR) and linked tenders.",
)
def list_vendors(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: Optional[str] = Query(default=None, description="Substring match on normalized or raw name"),
    country: Optional[str] = Query(default=None, description="Exact country name, case-insensitive"),
    sort_by: str = Query(default="total_value", pattern="^(total_awards|total_value|last_award_date|vendor_name)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    current_user: CurrentUser = Depends(require_role(*_AUDIT_ROLES)),
    db: Session = Depends(get_db),
):
    return get_vendors(
        db=db,
        page=page,
        page_size=page_size,
        search=search,
        country=country,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get(
    "/{vendor_id}",
    response_model=VendorDetail,
    status_code=status.HTTP_200_OK,
    summary="Get vendor profile and recent awards",
    description="Vendor profile with aggregate statistics and up to 100 most recent awards. Tax ID is masked below senior auditor.",
)
def read_vendor(
    vendor_id: UUID,
    current_user: CurrentUser = Depends(require_role(*_AUDIT_ROLES)),
    db: Session = Depends(get_db),
):
    vendor = get_vendor_by_id(db=db, vendor_id=vendor_id)
    if vendor.tax_id and current_user.role not in _UNMASKED_ROLES:
        vendor.tax_id = mask_gstin(vendor.tax_id)
    return vendor
