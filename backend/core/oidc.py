"""OpenID Connect authorization-code login against a government identity provider.

Flow:
1. build_authorization_request() returns the IdP URL. Its `state` is a short-lived token
   signed with this API's secret that carries a random nonce, so no server-side storage
   is needed and a forged or replayed-from-elsewhere state is rejected.
2. The IdP redirects the browser back with `code` and `state`.
3. exchange_code() checks the state, swaps the code for tokens at the token endpoint,
   and verifies the ID token's signature (JWKS), issuer, audience, expiry and nonce.

The IdP only proves identity. Which role the person gets is decided by the users table.
"""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlencode

import httpx
import jwt

from backend.core.config import settings
from backend.core.logging import get_logger

logger = get_logger("oidc")

STATE_PURPOSE = "oidc_state"
STATE_TTL = timedelta(minutes=10)
ID_TOKEN_ALGORITHMS = ["RS256", "RS384", "RS512", "ES256", "ES384", "PS256"]


class SSOError(Exception):
    """An SSO step failed. status_code is the HTTP status to return to the client."""

    def __init__(self, message: str, status_code: int = 401):
        super().__init__(message)
        self.status_code = status_code


def build_authorization_request() -> Tuple[str, str]:
    """Return (authorization_url, state)."""
    nonce = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    state = jwt.encode(
        {"purpose": STATE_PURPOSE, "nonce": nonce, "iat": now, "exp": now + STATE_TTL},
        settings.JWT_SECRET_KEY,
        algorithm="HS256",
    )
    params = {
        "response_type": "code",
        "client_id": settings.OIDC_CLIENT_ID,
        "redirect_uri": settings.OIDC_REDIRECT_URI,
        "scope": settings.OIDC_SCOPES,
        "state": state,
        "nonce": nonce,
    }
    return f"{settings.OIDC_AUTHORIZATION_ENDPOINT}?{urlencode(params)}", state


def _nonce_from_state(state: str) -> str:
    try:
        claims = jwt.decode(state, settings.JWT_SECRET_KEY, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise SSOError("The sign-in attempt expired. Start again.", 400)
    except jwt.PyJWTError:
        raise SSOError("Invalid SSO state.", 400)
    if claims.get("purpose") != STATE_PURPOSE or not claims.get("nonce"):
        raise SSOError("Invalid SSO state.", 400)
    return str(claims["nonce"])


def _post_token_request(code: str) -> Dict[str, Any]:
    """Exchange the authorization code at the IdP token endpoint (patched in tests)."""
    try:
        response = httpx.post(
            str(settings.OIDC_TOKEN_ENDPOINT),
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": settings.OIDC_REDIRECT_URI,
                "client_id": settings.OIDC_CLIENT_ID,
                "client_secret": settings.OIDC_CLIENT_SECRET,
            },
            headers={"Accept": "application/json"},
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        logger.error("SSO token endpoint unreachable: %s", exc)
        raise SSOError("The identity provider could not be reached.", 502)
    if response.status_code != 200:
        logger.warning("SSO token endpoint returned %s", response.status_code)
        raise SSOError("The identity provider rejected the sign-in code.", 401)
    return response.json()


_jwks_client: Optional[jwt.PyJWKClient] = None


def _signing_key_for(id_token: str) -> Any:
    """Fetch (and cache) the IdP key that signed id_token (patched in tests)."""
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = jwt.PyJWKClient(str(settings.OIDC_JWKS_URI), cache_keys=True)
    try:
        return _jwks_client.get_signing_key_from_jwt(id_token).key
    except jwt.PyJWKClientError as exc:
        logger.error("Could not load IdP signing key: %s", exc)
        raise SSOError("The identity provider's signing keys could not be loaded.", 502)


def exchange_code(code: str, state: str) -> Dict[str, Any]:
    """Validate state, exchange the code, verify the ID token; return its claims."""
    if not settings.sso_enabled:
        raise SSOError("SSO is not configured on this deployment.", 501)
    expected_nonce = _nonce_from_state(state)

    tokens = _post_token_request(code)
    id_token = tokens.get("id_token")
    if not id_token:
        raise SSOError("The identity provider returned no ID token.", 502)

    try:
        claims = jwt.decode(
            id_token,
            _signing_key_for(id_token),
            algorithms=ID_TOKEN_ALGORITHMS,
            audience=settings.OIDC_CLIENT_ID,
            issuer=settings.OIDC_ISSUER,
            options={"require": ["exp", "iat", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError as exc:
        logger.warning("Rejected SSO ID token: %s", exc)
        raise SSOError("The identity token could not be verified.", 401)

    if not secrets.compare_digest(str(claims.get("nonce", "")), expected_nonce):
        raise SSOError("The identity token does not belong to this sign-in attempt.", 401)
    if not claims.get("email"):
        raise SSOError("The identity provider did not share an email address.", 403)
    if claims.get("email_verified") is False:
        raise SSOError("The email address at the identity provider is not verified.", 403)
    return claims
