"""Pydantic schemas for authentication, token issuance, and user session profiles."""

from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    """User credentials for token issuance."""

    email: str = Field(..., example="auditor@assam.gov.in")
    password: str = Field(..., min_length=4, example="Auditor@2026")
    requested_role: Optional[str] = Field(None, example="auditor")


class UserProfileResponse(BaseModel):
    """User information returned upon authentication or /me query."""

    user_id: Optional[UUID] = None
    email: str
    full_name: str
    role: str
    department: Optional[str] = None
    permissions: List[str] = []


class TokenResponse(BaseModel):
    """JWT bearer token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: UserProfileResponse


class SSOCallbackRequest(BaseModel):
    """Authorization code and state returned by the identity provider redirect."""

    code: str = Field(..., min_length=1, max_length=4096)
    state: str = Field(..., min_length=1, max_length=4096)


class SSOConfigResponse(BaseModel):
    enabled: bool
    provider_name: str


class SSOAuthorizeResponse(BaseModel):
    authorization_url: str
    state: str


class RolePermissionInfo(BaseModel):
    role: str
    description: str
    permissions: List[str]
