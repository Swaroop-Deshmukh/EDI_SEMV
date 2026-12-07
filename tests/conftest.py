"""Shared pytest setup.

The API tests use a module-level TestClient without a context manager, so the app's
lifespan (which seeds demo accounts) does not run. Seed them once per session here.
"""

import pytest


@pytest.fixture(scope="session", autouse=True)
def _seed_demo_users():
    try:
        from backend.db.session import SessionLocal
        from backend.services.user_service import ensure_demo_users

        with SessionLocal() as db:
            ensure_demo_users(db)
    except Exception as exc:  # pragma: no cover - DB-less unit runs still work
        print(f"[conftest] demo users not seeded: {exc}")
    yield
