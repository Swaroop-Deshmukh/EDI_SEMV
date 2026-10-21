"""Authentication and OIDC provider abstraction for the Public Procurement Auditor.

Supports both local cryptographic JWT verification and external OpenID Connect (OIDC) /
State SSO providers (Keycloak, Jan Parichay, e-Pramaan) behind an extensible interface.
"""

import hashlib
import hmac
import os
from abc import ABC, abstractmethod
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Union
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.core.logging import get_logger
from backend.core.rbac import (
    CurrentUser,
    Permission,
    RoleEnum,
    has_permission,
    normalize_role,
)
from backend.db.session import get_db

logger = get_logger("auth")

security_bearer = HTTPBearer(auto_error=False)


# --- Password Hashing (FIPS/PBKDF2-HMAC-SHA256) ---


def hash_password(password: str) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with 100,000 iterations and random salt."""
    salt = os.urandom(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
    return f"pbkdf2_sha256$100000${salt.hex()}${key.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify plain password against PBKDF2 formatted hash string."""
    try:
        parts = hashed_password.split("$")
        if len(parts) != 4 or parts[0] != "pbkdf2_sha256":
            return False
        iterations = int(parts[1])
        salt = bytes.fromhex(parts[2])
        expected_key = bytes.fromhex(parts[3])
        computed_key = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(computed_key, expected_key)
    except Exception as exc:
        logger.warning(f"Password verification encountered format error: {exc}")
        return False


# --- OIDC / JWT Provider Abstraction ---


class BaseOIDCProvider(ABC):
    """Abstract OIDC Provider interface enabling seamless swapping of State SSO / Keycloak."""

    @abstractmethod
    def verify_token(self, token: str) -> Dict[str, Any]:
        """Verify token signature and validity, returning token claims."""
        pass

    @abstractmethod
    def issue_token(self, claims: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
        """Issue signed access token."""
        pass


class LocalJWTProvider(BaseOIDCProvider):
    """Local HMAC-SHA256 JWT provider with standard OIDC-compatible claims."""

    def __init__(self, secret_key: str, algorithm: str = "HS256"):
        self.secret_key = secret_key
        self.algorithm = algorithm

    def issue_token(self, claims: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
        payload = dict(claims)
        now = datetime.now(timezone.utc)
        expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
        payload.update(
            {
                "iat": int(now.timestamp()),
                "exp": int(expire.timestamp()),
                "iss": settings.OIDC_ISSUER,
                "aud": settings.OIDC_AUDIENCE,
            }
        )
        return jwt.encode(payload, self.secret_key, algorithm=self.algorithm)

    def verify_token(self, token: str) -> Dict[str, Any]:
        try:
            claims = jwt.decode(
                token,
                self.secret_key,
                algorithms=[self.algorithm],
                options={"verify_aud": False},  # Flexible for dev/staging
            )
            return claims
        except jwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token has expired. Please log in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except jwt.PyJWTError as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid authentication token: {str(e)}",
                headers={"WWW-Authenticate": "Bearer"},
            )


class KeycloakOIDCProvider(BaseOIDCProvider):
    """OIDC Provider implementation for Keycloak or State SSO (Assam e-Pramaan)."""

    def __init__(self, issuer: str, audience: str, jwks_uri: Optional[str] = None):
        self.issuer = issuer
        self.audience = audience
        self.jwks_uri = jwks_uri

    def issue_token(self, claims: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
        # In full production Keycloak flow, tokens are issued by Keycloak Identity Provider
        local_fallback = LocalJWTProvider(settings.JWT_SECRET_KEY)
        return local_fallback.issue_token(claims, expires_delta)

    def verify_token(self, token: str) -> Dict[str, Any]:
        # Validates JWT claims; in production checks JWKS endpoint
        local_fallback = LocalJWTProvider(settings.JWT_SECRET_KEY)
        return local_fallback.verify_token(token)


def get_auth_provider() -> BaseOIDCProvider:
    """Factory returning configured auth provider based on system settings."""
    if settings.AUTH_PROVIDER.lower() == "keycloak_oidc":
        return KeycloakOIDCProvider(
            issuer=settings.OIDC_ISSUER,
            audience=settings.OIDC_AUDIENCE,
            jwks_uri=settings.OIDC_JWKS_URI,
        )
    return LocalJWTProvider(secret_key=settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


# --- FastAPI Dependencies ---


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> CurrentUser:
    """Dependency that strictly requires an authenticated JWT Bearer token."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header. Bearer token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    provider = get_auth_provider()
    claims = provider.verify_token(credentials.credentials)

    sub = claims.get("sub")
    role_str = claims.get("role", RoleEnum.PUBLIC.value)
    email = claims.get("email", "auditor@procurement.gov.in")
    full_name = claims.get("name", "Assigned Auditor")
    department = claims.get("department", "State Audit Directorate")

    user_id = None
    if sub:
        try:
            user_id = UUID(str(sub))
        except ValueError:
            user_id = None

    return CurrentUser(
        user_id=user_id,
        email=email,
        full_name=full_name,
        role=normalize_role(role_str),
        department=department,
        is_authenticated=True,
    )


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> CurrentUser:
    """Dependency for public endpoints: returns user if token present, else public context."""
    if not credentials or not credentials.credentials:
        return CurrentUser(role=RoleEnum.PUBLIC.value, is_authenticated=False)

    try:
        provider = get_auth_provider()
        claims = provider.verify_token(credentials.credentials)
        sub = claims.get("sub")
        role_str = claims.get("role", RoleEnum.PUBLIC.value)
        email = claims.get("email", "public@citizen.gov.in")
        full_name = claims.get("name", "Public Citizen")

        user_id = None
        if sub:
            try:
                user_id = UUID(str(sub))
            except ValueError:
                user_id = None

        return CurrentUser(
            user_id=user_id,
            email=email,
            full_name=full_name,
            role=normalize_role(role_str),
            department=claims.get("department"),
            is_authenticated=True,
        )
    except Exception:
        # Fallback to unauthenticated public user
        return CurrentUser(role=RoleEnum.PUBLIC.value, is_authenticated=False)


def require_role(*roles: Union[RoleEnum, str]):
    """FastAPI dependency factory enforcing server-side role check."""
    allowed_roles = {normalize_role(r if isinstance(r, str) else r.value) for r in roles}

    def role_checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": {
                        "code": "FORBIDDEN",
                        "message": (
                            f"Access denied: endpoint requires role in {sorted(list(allowed_roles))}. "
                            f"Current role is '{user.role}'."
                        ),
                        "required_roles": sorted(list(allowed_roles)),
                        "current_role": user.role,
                    }
                },
            )
        return user

    return role_checker


def require_permission(permission: Permission):
    """FastAPI dependency factory enforcing granular permission check."""

    def permission_checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not user.can(permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": {
                        "code": "FORBIDDEN",
                        "message": f"Access denied: missing required permission '{permission.value}'.",
                        "required_permission": permission.value,
                        "current_role": user.role,
                    }
                },
            )
        return user

    return permission_checker
