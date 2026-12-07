"""Router for authentication, JWT issuance, and session introspection."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.core.auth import get_auth_provider, get_current_user
from backend.core.config import settings
from backend.core.logging import get_logger
from backend.core.oidc import SSOError, build_authorization_request, exchange_code
from backend.core.rbac import (
    ROLE_PERMISSIONS,
    CurrentUser,
    RoleEnum,
    normalize_role,
)
from backend.db.models import User
from backend.db.session import get_db
from backend.schemas.auth import (
    LoginRequest,
    RolePermissionInfo,
    SSOAuthorizeResponse,
    SSOCallbackRequest,
    SSOConfigResponse,
    TokenResponse,
    UserProfileResponse,
)
from backend.services.user_service import authenticate_user, can_assume_role, find_active_user

logger = get_logger("auth_router")

router = APIRouter(prefix="/auth", tags=["Authentication & Access Control"])

INVALID_CREDENTIALS = "Invalid email or password."
SSO_NOT_CONFIGURED = "SSO is not configured on this deployment. Use /api/v1/auth/login."


def _issue_session(user: User, role: str) -> TokenResponse:
    """Sign this API's session token for an authenticated user."""
    token_claims = {
        "sub": str(user.user_id),
        "email": user.email,
        "name": user.full_name,
        "role": role,
        "department": user.department,
    }
    return TokenResponse(
        access_token=get_auth_provider().issue_token(token_claims),
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserProfileResponse(
            user_id=user.user_id,
            email=user.email,
            full_name=user.full_name,
            role=role,
            department=user.department,
            permissions=[p.value for p in ROLE_PERMISSIONS.get(role, set())],
        ),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate user and issue JWT bearer token",
    description=(
        "Verifies the email and password against the users table (PBKDF2-SHA256). "
        "An optional requested_role may only lower the session's privilege, never raise it."
    ),
    responses={401: {"description": "Invalid credentials"}, 403: {"description": "Requested role not permitted"}},
)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    result = authenticate_user(db, email, payload.password)
    if result is None:
        logger.warning("Failed login attempt for '%s'.", email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=INVALID_CREDENTIALS,
            headers={"WWW-Authenticate": "Bearer"},
        )
    user, user_role = result

    role = user_role
    if payload.requested_role:
        requested = normalize_role(payload.requested_role)
        if not can_assume_role(user_role, requested):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Account role '{user_role}' cannot start a session as '{requested}'.",
            )
        role = requested

    logger.info("User '%s' authenticated with role '%s'.", user.email, role)
    return _issue_session(user, role)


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


@router.get(
    "/sso/config",
    response_model=SSOConfigResponse,
    summary="Whether government SSO is available on this deployment",
)
def sso_config():
    return SSOConfigResponse(enabled=settings.sso_enabled, provider_name=settings.OIDC_PROVIDER_NAME)


@router.get(
    "/sso/authorize",
    response_model=SSOAuthorizeResponse,
    summary="Start an SSO sign-in: returns the identity provider URL to redirect to",
    responses={501: {"description": "SSO not configured"}},
)
def sso_authorize():
    if not settings.sso_enabled:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=SSO_NOT_CONFIGURED)
    url, state = build_authorization_request()
    return SSOAuthorizeResponse(authorization_url=url, state=state)


@router.post(
    "/sso/callback",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Complete an SSO sign-in by exchanging the authorization code",
    description=(
        "Verifies state and the identity provider's ID token (signature, issuer, audience, nonce), "
        "then signs in the matching active account. The role comes from this system's users table, "
        "never from the identity provider."
    ),
    responses={
        400: {"description": "Invalid or expired state"},
        401: {"description": "Code or ID token rejected"},
        403: {"description": "Identity verified but no active account here"},
        501: {"description": "SSO not configured"},
    },
)
def sso_callback(payload: SSOCallbackRequest, db: Session = Depends(get_db)):
    if not settings.sso_enabled:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail=SSO_NOT_CONFIGURED)
    try:
        claims = exchange_code(payload.code, payload.state)
    except SSOError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))

    found = find_active_user(db, str(claims["email"]))
    if found is None:
        logger.warning("SSO identity '%s' has no active account.", claims["email"])
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your identity was verified, but you do not have an account on this system. Contact an administrator.",
        )
    user, role = found
    logger.info("User '%s' signed in via SSO with role '%s'.", user.email, role)
    return _issue_session(user, role)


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
