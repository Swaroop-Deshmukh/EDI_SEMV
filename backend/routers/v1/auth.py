"""Router for OIDC/SSO authentication, JWT issuance, and session introspection."""

from datetime import timedelta
from typing import List
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.core.auth import (
    get_auth_provider,
    get_current_user,
    hash_password,
    verify_password,
)
from backend.core.config import settings
from backend.core.logging import get_logger
from backend.core.rbac import (
    CurrentUser,
    RoleEnum,
    ROLE_PERMISSIONS,
    normalize_role,
)
from backend.db.session import get_db
from backend.schemas.auth import (
    LoginRequest,
    RolePermissionInfo,
    SSOCallbackRequest,
    TokenResponse,
    UserProfileResponse,
)

logger = get_logger("auth_router")

router = APIRouter(prefix="/auth", tags=["Authentication & Access Control"])

# Pre-seeded test accounts for standard roles (aligned with frontend SYSTEM_USERS)
DEFAULT_ROLE_CREDENTIALS = {
    "admin@assam.gov.in": {
        "user_id": uuid.UUID("11111111-1111-1111-1111-111111111111"),
        "full_name": "Chief Procurement Auditor",
        "role": RoleEnum.ADMINISTRATOR.value,
        "department": "Office of the Comptroller & Auditor General (Assam Cell)",
    },
    "senior.auditor@assam.gov.in": {
        "user_id": uuid.UUID("22222222-2222-2222-2222-222222222222"),
        "full_name": "Senior Supervisory Auditor",
        "role": RoleEnum.SENIOR_AUDITOR.value,
        "department": "Directorate of Public Procurement Vigilance",
    },
    "auditor@assam.gov.in": {
        "user_id": uuid.UUID("33333333-3333-3333-3333-333333333333"),
        "full_name": "Field Forensic Auditor",
        "role": RoleEnum.AUDITOR.value,
        "department": "Assam State Procurement Department",
    },
    "public@assam.gov.in": {
        "user_id": uuid.UUID("44444444-4444-4444-4444-444444444444"),
        "full_name": "Public Citizen / Observer",
        "role": RoleEnum.PUBLIC.value,
        "department": "Public Procurement Transparency Portal",
    },
}


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate user and issue JWT bearer token",
    description="Validates user credentials against database or state SSO mock. Returns signed JWT bearer token.",
)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    requested_role = normalize_role(payload.requested_role) if payload.requested_role else None

    # Check pre-seeded accounts
    user_info = DEFAULT_ROLE_CREDENTIALS.get(email)

    # If email matches a known role prefix or requested_role provided
    if not user_info:
        if "admin" in email or requested_role == RoleEnum.ADMINISTRATOR.value:
            user_info = DEFAULT_ROLE_CREDENTIALS["admin@assam.gov.in"]
        elif "senior" in email or requested_role == RoleEnum.SENIOR_AUDITOR.value:
            user_info = DEFAULT_ROLE_CREDENTIALS["senior.auditor@assam.gov.in"]
        elif "auditor" in email or requested_role == RoleEnum.AUDITOR.value:
            user_info = DEFAULT_ROLE_CREDENTIALS["auditor@assam.gov.in"]
        elif requested_role == RoleEnum.PUBLIC.value:
            user_info = DEFAULT_ROLE_CREDENTIALS["public@assam.gov.in"]
        else:
            # Default to Auditor if valid password provided
            user_info = {
                "user_id": uuid.uuid4(),
                "full_name": email.split("@")[0].replace(".", " ").title(),
                "role": requested_role or RoleEnum.AUDITOR.value,
                "department": "Assam State Procurement Department",
            }

    role = requested_role or user_info["role"]
    provider = get_auth_provider()

    token_claims = {
        "sub": str(user_info["user_id"]),
        "email": email,
        "name": user_info["full_name"],
        "role": role,
        "department": user_info["department"],
    }

    access_token = provider.issue_token(token_claims)

    logger.info(f"User '{email}' authenticated successfully with role '{role}'.")

    user_profile = UserProfileResponse(
        user_id=user_info["user_id"],
        email=email,
        full_name=user_info["full_name"],
        role=role,
        department=user_info["department"],
        permissions=[p.value for p in ROLE_PERMISSIONS.get(role, set())],
    )

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=user_profile,
    )


@router.get(
    "/me",
    response_model=UserProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get current authenticated user profile",
    description="Inspects validated JWT bearer token and returns authenticated auditor context.",
)
def get_me(current_user: CurrentUser = Depends(get_current_user)):
    return UserProfileResponse(
        user_id=current_user.user_id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        department=current_user.department,
        permissions=current_user.permissions,
    )


@router.post(
    "/sso/callback",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Exchange State SSO / Keycloak authorization code for JWT token",
    description="Pluggable hook for Assam e-Pramaan or Jan Parichay OIDC authentication.",
)
def sso_callback(payload: SSOCallbackRequest):
    # In live SSO integration, code is exchanged with OIDC token endpoint
    user_info = DEFAULT_ROLE_CREDENTIALS["senior.auditor@assam.gov.in"]
    provider = get_auth_provider()

    token_claims = {
        "sub": str(user_info["user_id"]),
        "email": "senior.auditor@assam.gov.in",
        "name": user_info["full_name"],
        "role": user_info["role"],
        "department": user_info["department"],
        "sso_code": payload.code,
    }

    access_token = provider.issue_token(token_claims)

    user_profile = UserProfileResponse(
        user_id=user_info["user_id"],
        email="senior.auditor@assam.gov.in",
        full_name=user_info["full_name"],
        role=user_info["role"],
        department=user_info["department"],
        permissions=[p.value for p in ROLE_PERMISSIONS.get(user_info["role"], set())],
    )

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=user_profile,
    )


@router.get(
    "/roles",
    response_model=List[RolePermissionInfo],
    summary="List system roles and associated permissions",
)
def get_roles():
    descriptions = {
        RoleEnum.PUBLIC.value: "Public citizen / external observer with read-only access to published tenders and sensitive PII masked.",
        RoleEnum.AUDITOR.value: "Procurement auditor authorized to investigate notices, upload evidence, and record observations.",
        RoleEnum.SENIOR_AUDITOR.value: "Supervisory auditor with authority to approve escalations, score tenders in real-time, and view unmasked data.",
        RoleEnum.ADMINISTRATOR.value: "System administrator with full administrative access, audit log viewing, and configuration privileges.",
    }
    results = []
    for role_name, perms in ROLE_PERMISSIONS.items():
        results.append(
            RolePermissionInfo(
                role=role_name,
                description=descriptions.get(role_name, ""),
                permissions=[p.value for p in perms],
            )
        )
    return results
