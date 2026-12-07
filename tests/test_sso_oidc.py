"""Government SSO (OIDC authorization-code flow).

The identity provider's network calls are stubbed, but ID-token verification runs for real
against an RSA key generated per test session: signature, issuer, audience, expiry, nonce.
"""

import time
from urllib.parse import parse_qs, urlparse

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from backend.core import oidc
from backend.core.config import settings
from backend.main import app

client = TestClient(app)

ISSUER = "https://sso.example.gov.in/realms/audit"
CLIENT_ID = "edi-semv-web"

_idp_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_attacker_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
def sso_on(monkeypatch):
    for name, value in {
        "OIDC_ISSUER": ISSUER,
        "OIDC_CLIENT_ID": CLIENT_ID,
        "OIDC_CLIENT_SECRET": "s3cret",
        "OIDC_AUTHORIZATION_ENDPOINT": ISSUER + "/protocol/openid-connect/auth",
        "OIDC_TOKEN_ENDPOINT": ISSUER + "/protocol/openid-connect/token",
        "OIDC_JWKS_URI": ISSUER + "/protocol/openid-connect/certs",
    }.items():
        monkeypatch.setattr(settings, name, value)
    monkeypatch.setattr(oidc, "_signing_key_for", lambda token: _idp_key.public_key())
    return monkeypatch


def _start_flow():
    res = client.get("/api/v1/auth/sso/authorize")
    assert res.status_code == 200
    body = res.json()
    query = parse_qs(urlparse(body["authorization_url"]).query)
    return body["state"], query["nonce"][0], query


def _id_token(nonce, email="sunita.deshmukh@audit.gov.in", key=_idp_key, **overrides):
    now = int(time.time())
    claims = {
        "iss": ISSUER,
        "aud": CLIENT_ID,
        "sub": "idp-user-1",
        "iat": now,
        "exp": now + 300,
        "nonce": nonce,
        "email": email,
        "email_verified": True,
    }
    claims.update(overrides)
    return jwt.encode(claims, key, algorithm="RS256")


def _idp_returns(monkeypatch, id_token):
    monkeypatch.setattr(oidc, "_post_token_request", lambda code: {"id_token": id_token, "access_token": "x"})


def test_sso_disabled_by_default():
    assert client.get("/api/v1/auth/sso/config").json()["enabled"] is False
    assert client.get("/api/v1/auth/sso/authorize").status_code == 501
    assert client.post("/api/v1/auth/sso/callback", json={"code": "c", "state": "s"}).status_code == 501


def test_authorize_url_has_required_params(sso_on):
    assert client.get("/api/v1/auth/sso/config").json()["enabled"] is True
    state, nonce, query = _start_flow()
    assert query["client_id"] == [CLIENT_ID]
    assert query["response_type"] == ["code"]
    assert "openid" in query["scope"][0]
    assert query["state"] == [state]
    assert nonce


def test_valid_sso_login_uses_database_role(sso_on):
    state, nonce, _ = _start_flow()
    # The IdP claims admin, but the account is a senior auditor in our users table.
    _idp_returns(sso_on, _id_token(nonce, roles=["administrator"]))
    res = client.post("/api/v1/auth/sso/callback", json={"code": "abc", "state": state})
    assert res.status_code == 200, res.text
    assert res.json()["user"]["role"] == "senior_auditor"
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {res.json()['access_token']}"})
    assert me.status_code == 200


def test_unknown_identity_is_forbidden(sso_on):
    state, nonce, _ = _start_flow()
    _idp_returns(sso_on, _id_token(nonce, email="stranger@example.com"))
    assert client.post("/api/v1/auth/sso/callback", json={"code": "abc", "state": state}).status_code == 403


@pytest.mark.parametrize(
    "overrides,key",
    [
        ({}, _attacker_key),  # signed by someone else
        ({"aud": "another-client"}, _idp_key),
        ({"iss": "https://evil.example"}, _idp_key),
        ({"exp": int(time.time()) - 10}, _idp_key),
        ({"nonce": "replayed-nonce"}, _idp_key),
    ],
)
def test_tampered_id_tokens_are_rejected(sso_on, overrides, key):
    state, nonce, _ = _start_flow()
    claims = {"nonce": nonce, **overrides}
    _idp_returns(sso_on, _id_token(claims.pop("nonce"), key=key, **claims))
    assert client.post("/api/v1/auth/sso/callback", json={"code": "abc", "state": state}).status_code == 401


def test_unverified_email_is_rejected(sso_on):
    state, nonce, _ = _start_flow()
    _idp_returns(sso_on, _id_token(nonce, email_verified=False))
    assert client.post("/api/v1/auth/sso/callback", json={"code": "abc", "state": state}).status_code == 403


def test_forged_state_is_rejected(sso_on):
    forged = jwt.encode({"purpose": "oidc_state", "nonce": "n", "exp": int(time.time()) + 60}, "wrong-key")
    _idp_returns(sso_on, _id_token("n"))
    assert client.post("/api/v1/auth/sso/callback", json={"code": "abc", "state": forged}).status_code == 400
