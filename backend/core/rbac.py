"""Role-Based Access Control (RBAC) and permission matrix for Public Procurement Auditor.

Enforces server-side authorization across roles:
  - Administrator: Full system oversight, audit log viewing, configuration.
  - Senior Auditor: Case escalation, case closure, real-time ML scoring, unmasked records.
  - Auditor: Case initiation, note/evidence logging, procurement surveillance.
  - Public: Read-only access to published tender notices with sensitive fields masked.
"""

from enum import Enum
from typing import List, Optional, Set
from uuid import UUID

from pydantic import BaseModel, Field


class RoleEnum(str, Enum):
    ADMINISTRATOR = "administrator"
    SENIOR_AUDITOR = "senior_auditor"
    AUDITOR = "auditor"
    PUBLIC = "public"


class Permission(str, Enum):
    # Public & Baseline
    TENDERS_READ = "tenders:read"

    # Auditor capabilities
    BUYERS_READ = "buyers:read"
    STATS_READ = "stats:read"
    INVESTIGATIONS_READ = "investigations:read"
    INVESTIGATIONS_CREATE = "investigations:create"
    INVESTIGATIONS_NOTE = "investigations:note"
    INVESTIGATIONS_EVIDENCE = "investigations:evidence"

    # Senior Auditor capabilities (Human-in-the-loop review)
    INVESTIGATIONS_ESCALATE = "investigations:escalate"
    INVESTIGATIONS_CLOSE = "investigations:close"
    TENDERS_SCORE = "tenders:score"

    # Administrator capabilities
    AUDIT_LOG_READ = "audit_log:read"
    USERS_MANAGE = "users:manage"
    SYSTEM_SETTINGS = "system:settings"


# Canonical permission mapping per role
ROLE_PERMISSIONS: dict[str, Set[Permission]] = {
    RoleEnum.PUBLIC.value: {
        Permission.TENDERS_READ,
    },
    RoleEnum.AUDITOR.value: {
        Permission.TENDERS_READ,
        Permission.BUYERS_READ,
        Permission.STATS_READ,
        Permission.INVESTIGATIONS_READ,
        Permission.INVESTIGATIONS_CREATE,
        Permission.INVESTIGATIONS_NOTE,
        Permission.INVESTIGATIONS_EVIDENCE,
    },
    RoleEnum.SENIOR_AUDITOR.value: {
        Permission.TENDERS_READ,
        Permission.BUYERS_READ,
        Permission.STATS_READ,
        Permission.INVESTIGATIONS_READ,
        Permission.INVESTIGATIONS_CREATE,
        Permission.INVESTIGATIONS_NOTE,
        Permission.INVESTIGATIONS_EVIDENCE,
        Permission.INVESTIGATIONS_ESCALATE,
        Permission.INVESTIGATIONS_CLOSE,
        Permission.TENDERS_SCORE,
        Permission.AUDIT_LOG_READ,
    },
    RoleEnum.ADMINISTRATOR.value: {
        Permission.TENDERS_READ,
        Permission.BUYERS_READ,
        Permission.STATS_READ,
        Permission.INVESTIGATIONS_READ,
        Permission.INVESTIGATIONS_CREATE,
        Permission.INVESTIGATIONS_NOTE,
        Permission.INVESTIGATIONS_EVIDENCE,
        Permission.INVESTIGATIONS_ESCALATE,
        Permission.INVESTIGATIONS_CLOSE,
        Permission.TENDERS_SCORE,
        Permission.AUDIT_LOG_READ,
        Permission.USERS_MANAGE,
        Permission.SYSTEM_SETTINGS,
    },
}


def normalize_role(role_name: Optional[str]) -> str:
    """Normalize user role string into standard RoleEnum value."""
    if not role_name:
        return RoleEnum.PUBLIC.value
    clean = role_name.strip().lower().replace(" ", "_")
    if clean in ("admin", "administrator"):
        return RoleEnum.ADMINISTRATOR.value
    if clean in ("senior_auditor", "seniorauditor", "supervisory_auditor"):
        return RoleEnum.SENIOR_AUDITOR.value
    if clean in ("auditor", "investigator", "officer"):
        return RoleEnum.AUDITOR.value
    return RoleEnum.PUBLIC.value


def has_permission(role: str, permission: Permission) -> bool:
    """Check if given role has a required permission."""
    norm = normalize_role(role)
    perms = ROLE_PERMISSIONS.get(norm, set())
    return permission in perms


class CurrentUser(BaseModel):
    """Authenticated user context injected into request handlers."""

    user_id: Optional[UUID] = None
    email: str = "anonymous@public.procurement.gov.in"
    full_name: str = "Public Citizen"
    role: str = RoleEnum.PUBLIC.value
    department: Optional[str] = None
    is_authenticated: bool = False

    @property
    def permissions(self) -> List[str]:
        norm = normalize_role(self.role)
        return [p.value for p in ROLE_PERMISSIONS.get(norm, set())]

    def can(self, permission: Permission) -> bool:
        return has_permission(self.role, permission)
