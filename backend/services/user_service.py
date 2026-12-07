"""User accounts: credential verification and idempotent seeding of demo accounts.

Passwords are stored as PBKDF2-HMAC-SHA256 hashes (see backend.core.auth.hash_password).
Demo accounts are only created when settings.SEED_DEMO_USERS is enabled, which the
production configuration check forbids.
"""

import uuid
from dataclasses import dataclass
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from backend.core.auth import hash_password, verify_password
from backend.core.config import settings
from backend.core.logging import get_logger
from backend.core.rbac import ROLE_PERMISSIONS, RoleEnum, normalize_role
from backend.db.models import Role, User

logger = get_logger("user_service")

# Privilege order, lowest first. A user may request a session at or below their own role.
ROLE_RANK = {
    RoleEnum.PUBLIC.value: 0,
    RoleEnum.AUDITOR.value: 1,
    RoleEnum.SENIOR_AUDITOR.value: 2,
    RoleEnum.ADMINISTRATOR.value: 3,
}

ROLE_DESCRIPTIONS = {
    RoleEnum.PUBLIC.value: "Public observer with read-only access and PII masked.",
    RoleEnum.AUDITOR.value: "Field auditor: triage, investigate, record notes and evidence.",
    RoleEnum.SENIOR_AUDITOR.value: "Supervisory auditor: escalations, rescoring, unmasked data.",
    RoleEnum.ADMINISTRATOR.value: "Administrator: full access including audit log and pipeline.",
}


@dataclass(frozen=True)
class DemoAccount:
    user_id: uuid.UUID
    email: str
    full_name: str
    role: str
    department: str


# Stable IDs so investigations and audit entries keep pointing at the same demo users.
DEMO_ACCOUNTS: List[DemoAccount] = [
    DemoAccount(
        uuid.UUID("11111111-1111-1111-1111-111111111111"),
        "admin@assam.gov.in",
        "Chief Procurement Auditor",
        RoleEnum.ADMINISTRATOR.value,
        "Office of the Comptroller & Auditor General (Assam Cell)",
    ),
    DemoAccount(
        uuid.UUID("22222222-2222-2222-2222-222222222222"),
        "senior.auditor@assam.gov.in",
        "Senior Supervisory Auditor",
        RoleEnum.SENIOR_AUDITOR.value,
        "Directorate of Public Procurement Vigilance",
    ),
    DemoAccount(
        uuid.UUID("33333333-3333-3333-3333-333333333333"),
        "auditor@assam.gov.in",
        "Field Forensic Auditor",
        RoleEnum.AUDITOR.value,
        "Assam State Procurement Department",
    ),
    DemoAccount(
        uuid.UUID("44444444-4444-4444-4444-444444444444"),
        "public@assam.gov.in",
        "Public Citizen / Observer",
        RoleEnum.PUBLIC.value,
        "Public Procurement Transparency Portal",
    ),
    # Personas shown in the frontend login screen and role switcher.
    DemoAccount(
        uuid.UUID("55555555-5555-5555-5555-555555555551"),
        "rajesh.sharma@audit.gov.in",
        "Rajesh Sharma",
        RoleEnum.AUDITOR.value,
        "Assam State Procurement Department",
    ),
    DemoAccount(
        uuid.UUID("55555555-5555-5555-5555-555555555552"),
        "sunita.deshmukh@audit.gov.in",
        "Sunita Deshmukh",
        RoleEnum.SENIOR_AUDITOR.value,
        "Directorate of Public Procurement Vigilance",
    ),
    DemoAccount(
        uuid.UUID("55555555-5555-5555-5555-555555555553"),
        "vikram.rao@gov.in",
        "Vikram Rao",
        RoleEnum.ADMINISTRATOR.value,
        "Office of the Comptroller & Auditor General (Assam Cell)",
    ),
]


def _has_valid_hash(password_hash: Optional[str]) -> bool:
    return bool(password_hash) and password_hash.startswith("pbkdf2_sha256$") and password_hash.count("$") == 3


def _get_or_create_role(db: Session, role_name: str) -> Role:
    role = db.query(Role).filter(Role.role_name == role_name).first()
    if role is None:
        role = Role(
            role_id=uuid.uuid4(),
            role_name=role_name,
            description=ROLE_DESCRIPTIONS.get(role_name),
            permissions=sorted(p.value for p in ROLE_PERMISSIONS.get(role_name, set())),
        )
        db.add(role)
        db.flush()
    return role


def ensure_demo_users(db: Session, password: Optional[str] = None) -> int:
    """Create missing demo users and give a real hash to any demo user without one.

    Never overwrites a valid existing hash, so a changed password survives restarts.
    Returns the number of users created or repaired.
    """
    password = password or settings.DEMO_USER_PASSWORD
    changed = 0
    for acct in DEMO_ACCOUNTS:
        role = _get_or_create_role(db, acct.role)
        user = db.query(User).filter(User.email == acct.email).first()
        if user is None:
            db.add(
                User(
                    user_id=acct.user_id,
                    email=acct.email,
                    password_hash=hash_password(password),
                    full_name=acct.full_name,
                    role_id=role.role_id,
                    department=acct.department,
                    is_active=True,
                )
            )
            changed += 1
        elif not _has_valid_hash(user.password_hash):
            user.password_hash = hash_password(password)
            changed += 1
    db.commit()
    if changed:
        logger.info("Seeded or repaired %d demo user account(s).", changed)
    return changed


def authenticate_user(db: Session, email: str, password: str) -> Optional[Tuple[User, str]]:
    """Return (user, role_name) when the email/password pair is valid and the account is active."""
    user = db.query(User).filter(User.email == email.strip().lower()).first()
    if user is None or not user.is_active or not _has_valid_hash(user.password_hash):
        # Burn comparable time so response timing does not reveal whether the account exists.
        verify_password(password, "pbkdf2_sha256$100000$00$00")
        return None
    if not verify_password(password, user.password_hash):
        return None
    role = db.query(Role).filter(Role.role_id == user.role_id).first()
    return user, normalize_role(role.role_name if role else None)


def find_active_user(db: Session, email: str) -> Optional[Tuple[User, str]]:
    """Return (user, role_name) for an active account with this email, for SSO sign-in."""
    user = db.query(User).filter(User.email == email.strip().lower(), User.is_active.is_(True)).first()
    if user is None:
        return None
    role = db.query(Role).filter(Role.role_id == user.role_id).first()
    return user, normalize_role(role.role_name if role else None)


def can_assume_role(user_role: str, requested_role: str) -> bool:
    """A user may start a session at their own privilege level or lower, never higher."""
    return ROLE_RANK.get(requested_role, -1) <= ROLE_RANK.get(user_role, -1)
