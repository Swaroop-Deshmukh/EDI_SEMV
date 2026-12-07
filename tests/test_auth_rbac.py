"""
test_auth_rbac.py
-----------------
Comprehensive security and authorization test suite for Phase 7:
1. Authentication & JWT issuance (/login, /me, /roles, SSO callback)
2. Role-Based Access Control (RBAC) permission enforcement & 403 Forbidden boundaries
3. Digital Personal Data Protection Act (DPDPA) 2023 field-level sensitive data masking
4. Evidence file upload constraints (file size limits & MIME type whitelist)
5. OWASP Recommended Security Response Headers middleware
6. Supervisory review / Human-in-the-loop escalation authorization constraints
"""

import time
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.core.auth import get_auth_provider, hash_password, verify_password
from backend.core.masking import (
    apply_role_masking,
    mask_din,
    mask_email,
    mask_gstin,
    mask_pan,
    mask_phone,
)
from backend.core.rbac import (
    ROLE_PERMISSIONS,
    CurrentUser,
    Permission,
    RoleEnum,
    has_permission,
    normalize_role,
)
from backend.main import app

client = TestClient(app)


# --- Helper Fixtures ---


@pytest.fixture
def admin_token() -> str:
    res = client.post("/api/v1/auth/login", json={"email": "admin@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    return res.json()["access_token"]


@pytest.fixture
def senior_auditor_token() -> str:
    res = client.post("/api/v1/auth/login", json={"email": "senior.auditor@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    return res.json()["access_token"]


@pytest.fixture
def auditor_token() -> str:
    res = client.post("/api/v1/auth/login", json={"email": "auditor@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    return res.json()["access_token"]


@pytest.fixture
def public_token() -> str:
    res = client.post("/api/v1/auth/login", json={"email": "public@assam.gov.in", "password": "Auditor@2026"})
    assert res.status_code == 200
    return res.json()["access_token"]


# ==============================================================================
# 1. Cryptographic Password Hashing & Token Verification
# ==============================================================================


def test_password_hashing_and_verification():
    pw = "SuperSecure@2026"
    hashed = hash_password(pw)
    assert hashed.startswith("pbkdf2_sha256$100000$")
    assert verify_password(pw, hashed) is True
    assert verify_password("WrongPassword", hashed) is False
    assert verify_password(pw, "malformed$hash") is False


def test_auth_login_preseeded_accounts():
    for email, expected_role in [
        ("admin@assam.gov.in", RoleEnum.ADMINISTRATOR.value),
        ("senior.auditor@assam.gov.in", RoleEnum.SENIOR_AUDITOR.value),
        ("auditor@assam.gov.in", RoleEnum.AUDITOR.value),
        ("public@assam.gov.in", RoleEnum.PUBLIC.value),
    ]:
        res = client.post("/api/v1/auth/login", json={"email": email, "password": "Auditor@2026"})
        assert res.status_code == 200
        data = res.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"
        assert data["user"]["role"] == expected_role
        assert len(data["user"]["permissions"]) > 0


def test_auth_login_rejects_wrong_password():
    res = client.post("/api/v1/auth/login", json={"email": "admin@assam.gov.in", "password": "not-the-password"})
    assert res.status_code == 401


def test_auth_login_rejects_unknown_account():
    # Previously any email containing "admin" received an administrator token.
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "attacker.admin@example.com", "password": "whatever123", "requested_role": "administrator"},
    )
    assert res.status_code == 401


def test_auth_login_cannot_escalate_role():
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "auditor@assam.gov.in", "password": "Auditor@2026", "requested_role": "administrator"},
    )
    assert res.status_code == 403


def test_auth_login_can_downgrade_role():
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@assam.gov.in", "password": "Auditor@2026", "requested_role": "auditor"},
    )
    assert res.status_code == 200
    assert res.json()["user"]["role"] == RoleEnum.AUDITOR.value


def test_frontend_persona_accounts_can_log_in():
    for email, role in [
        ("rajesh.sharma@audit.gov.in", RoleEnum.AUDITOR.value),
        ("sunita.deshmukh@audit.gov.in", RoleEnum.SENIOR_AUDITOR.value),
        ("vikram.rao@gov.in", RoleEnum.ADMINISTRATOR.value),
    ]:
        res = client.post("/api/v1/auth/login", json={"email": email, "password": "Auditor@2026"})
        assert res.status_code == 200, email
        assert res.json()["user"]["role"] == role


def test_sso_callback_does_not_issue_tokens():
    res = client.post("/api/v1/auth/sso/callback", json={"code": "anything", "state": "anything"})
    assert res.status_code == 501
    assert "access_token" not in res.text


def test_forged_token_with_wrong_audience_is_rejected():
    import jwt as pyjwt

    from backend.core.config import settings

    forged = pyjwt.encode(
        {
            "sub": str(uuid4()),
            "role": "administrator",
            "aud": "someone-else",
            "iss": settings.APP_TOKEN_ISSUER,
            "exp": int(time.time()) + 600,
        },
        settings.JWT_SECRET_KEY,
        algorithm="HS256",
    )
    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert res.status_code == 401


def test_production_settings_validation_flags_unsafe_defaults():
    from backend.core.config import INSECURE_DEV_JWT_SECRET, Settings, validate_runtime_settings

    unsafe = Settings(JWT_SECRET_KEY=INSECURE_DEV_JWT_SECRET, CORS_ORIGINS=["*"], SEED_DEMO_USERS=True)
    assert len(validate_runtime_settings(unsafe)) == 3

    safe = Settings(JWT_SECRET_KEY="x" * 48, CORS_ORIGINS=["https://audit.example.gov.in"], SEED_DEMO_USERS=False)
    assert validate_runtime_settings(safe) == []


def test_auth_me_endpoint(auditor_token):
    # Unauthenticated -> 401
    res_unauth = client.get("/api/v1/auth/me")
    assert res_unauth.status_code == 401

    # Authenticated -> 200 with profile
    res_auth = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {auditor_token}"})
    assert res_auth.status_code == 200
    profile = res_auth.json()
    assert profile["email"] == "auditor@assam.gov.in"
    assert profile["role"] == "auditor"
    assert "investigations:read" in profile["permissions"]


def test_auth_roles_directory():
    res = client.get("/api/v1/auth/roles")
    assert res.status_code == 200
    roles = res.json()
    role_names = [r["role"] for r in roles]
    assert RoleEnum.ADMINISTRATOR.value in role_names
    assert RoleEnum.SENIOR_AUDITOR.value in role_names
    assert RoleEnum.AUDITOR.value in role_names
    assert RoleEnum.PUBLIC.value in role_names


# ==============================================================================
# 2. Role-Based Access Control (RBAC) & Permission Boundaries
# ==============================================================================


def test_rbac_normalization_and_permissions():
    assert normalize_role("Admin") == RoleEnum.ADMINISTRATOR.value
    assert normalize_role("Senior Auditor") == RoleEnum.SENIOR_AUDITOR.value
    assert normalize_role("Auditor") == RoleEnum.AUDITOR.value
    assert normalize_role("Unknown") == RoleEnum.PUBLIC.value

    assert has_permission(RoleEnum.ADMINISTRATOR.value, Permission.SYSTEM_SETTINGS) is True
    assert has_permission(RoleEnum.SENIOR_AUDITOR.value, Permission.TENDERS_SCORE) is True
    assert has_permission(RoleEnum.AUDITOR.value, Permission.TENDERS_SCORE) is False
    assert has_permission(RoleEnum.PUBLIC.value, Permission.STATS_READ) is False


def test_supervisory_case_escalation_and_closure_rbac(auditor_token, senior_auditor_token):
    case_id = str(uuid4())

    # Auditor attempting to escalate case -> 403 Forbidden (SUPERVISORY_ESCALATION_REQUIRED)
    res_aud_esc = client.patch(
        f"/api/v1/investigations/{case_id}",
        json={"status": "Escalated"},
        headers={"Authorization": f"Bearer {auditor_token}"},
    )
    assert res_aud_esc.status_code == 403
    assert "SUPERVISORY_ESCALATION_REQUIRED" in str(res_aud_esc.json())

    # Auditor attempting to close case -> 403 Forbidden (SUPERVISORY_CLOSURE_REQUIRED)
    res_aud_cls = client.patch(
        f"/api/v1/investigations/{case_id}",
        json={"status": "Closed"},
        headers={"Authorization": f"Bearer {auditor_token}"},
    )
    assert res_aud_cls.status_code == 403
    assert "SUPERVISORY_CLOSURE_REQUIRED" in str(res_aud_cls.json())


def test_scoring_access_control(auditor_token, senior_auditor_token, public_token):
    scoring_payload = {
        "title": "Road Construction Package",
        "category": "Works",
        "procurement_method": "Open",
        "estimated_value": 15000000.0,
        "number_of_tenderers": 4,
        "submission_window_days": 21.0,
        "duration_days": 120,
        "date_inversion_flag": 0,
        "is_published_weekend": 0,
    }

    # Unauthenticated -> 401
    res_anon = client.post("/api/v1/scoring/score", json=scoring_payload)
    assert res_anon.status_code == 401

    # Public role -> 403 Forbidden
    res_pub = client.post(
        "/api/v1/scoring/score", json=scoring_payload, headers={"Authorization": f"Bearer {public_token}"}
    )
    assert res_pub.status_code == 403

    # Auditor role -> 403 Forbidden (requires Senior Auditor or Admin)
    res_aud = client.post(
        "/api/v1/scoring/score", json=scoring_payload, headers={"Authorization": f"Bearer {auditor_token}"}
    )
    assert res_aud.status_code == 403

    # Senior Auditor role -> 200 OK
    res_snr = client.post(
        "/api/v1/scoring/score", json=scoring_payload, headers={"Authorization": f"Bearer {senior_auditor_token}"}
    )
    assert res_snr.status_code == 200
    data = res_snr.json()
    assert "risk_score" in data
    assert "risk_band" in data
    assert "top_drivers" in data


def test_audit_log_access_control(auditor_token, admin_token, senior_auditor_token):
    from unittest.mock import patch

    from backend.schemas.common import PaginatedResponse

    # Unauthenticated -> 401
    assert client.get("/api/v1/audit-log").status_code == 401

    # Auditor -> 403 Forbidden
    res_aud = client.get("/api/v1/audit-log", headers={"Authorization": f"Bearer {auditor_token}"})
    assert res_aud.status_code == 403

    # Senior Auditor & Admin -> Allowed (mock service to avoid connection error if DB offline)
    with patch(
        "backend.routers.v1.audit.get_audit_logs",
        return_value=PaginatedResponse(items=[], total=0, page=1, page_size=20, total_pages=1),
    ):
        res_snr = client.get("/api/v1/audit-log", headers={"Authorization": f"Bearer {senior_auditor_token}"})
        assert res_snr.status_code == 200

        res_adm = client.get("/api/v1/audit-log", headers={"Authorization": f"Bearer {admin_token}"})
        assert res_adm.status_code == 200


# ==============================================================================
# 3. DPDPA 2023 Field-Level Sensitive Data Masking
# ==============================================================================


def test_dpdpa_individual_masking_algorithms():
    # PAN: ABCDE1234F -> AB******4F
    assert mask_pan("ABCDE1234F") == "AB******4F"
    assert mask_pan(None) is None

    # GSTIN: 18AAACH2702H1Z1 -> 18***********Z1
    assert mask_gstin("18AAACH2702H1Z1") == "18***********Z1"
    assert mask_gstin(None) is None

    # DIN: 01234567 -> ******67
    assert mask_din("01234567") == "******67"
    assert mask_din(None) is None

    # Email
    assert mask_email("auditor@assam.gov.in") == "a*****r@assam.gov.in"
    assert mask_email(None) is None

    # Phone
    assert mask_phone("+91 9876543210") == "+91 ********10"
    assert mask_phone(None) is None


def test_role_based_data_masking_matrix():
    payload = {
        "tender_id": str(uuid4()),
        "pan": "ABCDE1234F",
        "gstin": "18AAACH2702H1Z1",
        "contact_email": "officer@assam.gov.in",
        "contact_phone": "+91 9876543210",
    }

    # Public: Everything masked
    pub_masked = apply_role_masking(payload, RoleEnum.PUBLIC.value)
    assert pub_masked["pan"] == "AB******4F"
    assert pub_masked["gstin"] == "18***********Z1"
    assert pub_masked["contact_email"] == "o*****r@assam.gov.in"
    assert pub_masked["contact_phone"] == "+91 ********10"

    # Auditor: GSTIN preserved for official cross-matching, PAN and phone masked
    aud_masked = apply_role_masking(payload, RoleEnum.AUDITOR.value)
    assert aud_masked["gstin"] == "18AAACH2702H1Z1"
    assert aud_masked["pan"] == "AB******4F"
    assert aud_masked["contact_phone"] == "+91 ********10"

    # Senior Auditor / Administrator: Full unmasked forensic access
    snr_masked = apply_role_masking(payload, RoleEnum.SENIOR_AUDITOR.value)
    assert snr_masked["pan"] == "ABCDE1234F"
    assert snr_masked["gstin"] == "18AAACH2702H1Z1"
    assert snr_masked["contact_phone"] == "+91 9876543210"

    adm_masked = apply_role_masking(payload, RoleEnum.ADMINISTRATOR.value)
    assert adm_masked["pan"] == "ABCDE1234F"


# ==============================================================================
# 4. Evidence Upload Security Constraints (File Size & MIME Whitelist)
# ==============================================================================


def test_evidence_file_upload_security_validation():
    from backend.core.config import settings

    # Whitelisted MIME types
    assert "application/pdf" in settings.ALLOWED_EVIDENCE_MIME_TYPES
    assert "image/png" in settings.ALLOWED_EVIDENCE_MIME_TYPES
    assert "application/x-executable" not in settings.ALLOWED_EVIDENCE_MIME_TYPES

    # Size limit: 10MB
    assert settings.MAX_EVIDENCE_FILE_SIZE_BYTES == 10 * 1024 * 1024


# ==============================================================================
# 5. OWASP Recommended Security Response Headers
# ==============================================================================


def test_owasp_security_headers_present():
    res = client.get("/health")
    assert res.status_code == 200

    # MIME type sniffing protection
    assert res.headers.get("x-content-type-options") == "nosniff"

    # Clickjacking protection
    assert res.headers.get("x-frame-options") == "DENY"

    # Legacy XSS protection
    assert res.headers.get("x-xss-protection") == "1; mode=block"

    # HSTS
    assert "max-age=31536000" in res.headers.get("strict-transport-security", "")

    # Referrer policy
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    # Permissions policy
    assert "camera=()" in res.headers.get("permissions-policy", "")

    # Content Security Policy
    assert "default-src 'self'" in res.headers.get("content-security-policy", "")
