"""
test_database.py
----------------
Integration tests for Phase 4: PostgreSQL database schema, Alembic migrations,
append-only audit log triggers, idempotent bulk loading, and search indexes.
"""

import os
import subprocess
from pathlib import Path

import psycopg2
import pytest
from dotenv import load_dotenv
from psycopg2 import errors

from src.db.load_postgres import (
    get_database_url,
    load_all,
    reconcile_row_counts,
)

load_dotenv()

# Test database URL resolution
TEST_DB_URL = os.getenv(
    "TEST_DATABASE_URL", os.getenv("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:5432/procurement_test_db")
)


def is_postgres_available(url: str) -> bool:
    """Check if test PostgreSQL instance is reachable."""
    try:
        conn = psycopg2.connect(url, connect_timeout=3)
        conn.close()
        return True
    except Exception:
        return False


pytestmark = pytest.mark.skipif(
    not is_postgres_available(TEST_DB_URL),
    reason="PostgreSQL test database is not reachable at TEST_DATABASE_URL",
)


@pytest.fixture(scope="module")
def db_conn():
    """Module-scoped database connection to test database."""
    conn = psycopg2.connect(TEST_DB_URL)
    conn.autocommit = False
    yield conn
    conn.close()


def test_alembic_upgrade_head():
    """Verify alembic upgrade head runs cleanly and builds full schema."""
    env = os.environ.copy()
    env["DATABASE_URL"] = TEST_DB_URL

    res = subprocess.run(
        ["alembic", "upgrade", "head"],
        env=env,
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, f"Alembic upgrade failed: {res.stderr}"

    # Verify tables created
    conn = psycopg2.connect(TEST_DB_URL)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;"
        )
        tables = [r[0] for r in cur.fetchall()]
    conn.close()

    expected_tables = {
        "buyers",
        "tenders",
        "items",
        "tender_milestones",
        "suppliers",
        "contracts",
        "tender_contract_link",
        "invoices",
        "invoice_items",
        "roles",
        "users",
        "tender_scores",
        "score_drivers",
        "investigations",
        "investigation_notes",
        "evidence",
        "audit_log",
    }
    assert expected_tables.issubset(set(tables)), f"Missing tables: {expected_tables - set(tables)}"


def test_audit_log_append_only(db_conn):
    """Verify that audit_log allows INSERT but prohibits UPDATE and DELETE via trigger."""
    with db_conn.cursor() as cur:
        # 1. INSERT must succeed
        cur.execute("""
            INSERT INTO audit_log (action, entity_type, entity_id, changes)
            VALUES ('TEST_INIT', 'tender', 't-001', '{"test": true}'::jsonb)
            RETURNING log_id;
        """)
        log_id = cur.fetchone()[0]
    db_conn.commit()

    # 2. UPDATE must be blocked
    with db_conn.cursor() as cur:
        with pytest.raises(errors.RaiseException) as exc_update:
            cur.execute(
                "UPDATE audit_log SET action = 'MODIFIED' WHERE log_id = %s;",
                (log_id,),
            )
        assert "audit_log is append-only" in str(exc_update.value)
    db_conn.rollback()

    # 3. DELETE must be blocked
    with db_conn.cursor() as cur:
        with pytest.raises(errors.RaiseException) as exc_delete:
            cur.execute(
                "DELETE FROM audit_log WHERE log_id = %s;",
                (log_id,),
            )
        assert "audit_log is append-only" in str(exc_delete.value)
    db_conn.rollback()


def test_bulk_load_and_reconciliation():
    """Verify idempotent bulk load reconciles 100% of rows against source CSVs."""
    reconciliation = load_all(
        database_url=TEST_DB_URL,
        processed_dir=Path("data/processed"),
        scored_dir=Path("data/scored"),
        batch_size=5000,
        model_version="1.0.0",
    )

    assert len(reconciliation) == 6
    for item in reconciliation:
        assert item["status"] == "MATCH", (
            f"Table {item['table_name']} mismatch: DB={item['db_rows']} CSV={item['csv_rows']}"
        )
        assert item["difference"] == 0


def test_bulk_load_idempotency_no_duplicate_rows():
    """Verify that executing bulk load twice results in identical row counts."""
    # First get existing counts
    conn = psycopg2.connect(TEST_DB_URL)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM tenders;")
        initial_tenders = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM buyers;")
        initial_buyers = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM tender_scores;")
        initial_scores = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM score_drivers;")
        initial_drivers = cur.fetchone()[0]
    conn.close()

    # Execute loader second time
    reconciliation = load_all(
        database_url=TEST_DB_URL,
        processed_dir=Path("data/processed"),
        scored_dir=Path("data/scored"),
        batch_size=5000,
        model_version="1.0.0",
    )

    # Verify counts remain identical
    conn = psycopg2.connect(TEST_DB_URL)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM tenders;")
        assert cur.fetchone()[0] == initial_tenders
        cur.execute("SELECT count(*) FROM buyers;")
        assert cur.fetchone()[0] == initial_buyers
        cur.execute("SELECT count(*) FROM tender_scores;")
        assert cur.fetchone()[0] == initial_scores
        cur.execute("SELECT count(*) FROM score_drivers;")
        assert cur.fetchone()[0] == initial_drivers
    conn.close()


def test_full_text_search_index(db_conn):
    """Verify full-text search tsvector query operates properly with GIN index."""
    with db_conn.cursor() as cur:
        cur.execute("""
            SELECT tender_id, title
            FROM tenders
            WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
                  @@ plainto_tsquery('english', 'Dormitory Kamakhya')
            LIMIT 5;
        """)
        results = cur.fetchall()
        assert len(results) >= 1
        assert "Kamakhya" in results[0][1]


def test_pg_trgm_fuzzy_buyer_search(db_conn):
    """Verify pg_trgm fuzzy matching on buyers table."""
    with db_conn.cursor() as cur:
        cur.execute("""
            SELECT buyer_name, similarity(buyer_name, 'Dept of Tourism') AS sml
            FROM buyers
            WHERE buyer_name % 'Dept of Tourism' OR similarity(buyer_name, 'Dept of Tourism') > 0.3
            ORDER BY sml DESC
            LIMIT 1;
        """)
        res = cur.fetchone()
        assert res is not None
        assert "Tourism" in res[0]
        assert float(res[1]) > 0.4


def test_common_filters_and_scores(db_conn):
    """Verify queries filtering by buyer, stage, category, and risk score execute properly."""
    with db_conn.cursor() as cur:
        cur.execute("""
            SELECT t.tender_id, t.category, t.stage, s.risk_score, s.risk_band
            FROM tenders t
            JOIN tender_scores s ON t.tender_id = s.tender_id
            WHERE t.category = 'Works'
              AND s.risk_band IN ('High', 'Critical')
            LIMIT 10;
        """)
        rows = cur.fetchall()
        assert isinstance(rows, list)
        for r in rows:
            assert r[1] == "Works"
            assert r[4] in ("High", "Critical")
            assert float(r[3]) >= 0.0
