# Phase 4 Implementation Report: Real Database Architecture & Ingestion

**Repository:** AI Public Procurement Auditor (`EDI_SEMV`)  
**Branch:** `phase-4-real-database`  
**Date:** 2026-10-20  
**Status:** COMPLETE (All Acceptance Criteria Verified)

---

## 1. Executive Summary

Phase 4 transitioned the AI Public Procurement Auditor from standalone CSV flat files to a fully production-ready relational database architecture powered by PostgreSQL, Alembic migrations, and an idempotent bulk loader.

All schema inconsistencies were audited and fixed. Application tables necessary for auditor workflows (`tender_scores`, `score_drivers`, `investigations`, `investigation_notes`, `evidence`, `users`, `roles`, and an append-only `audit_log`) were designed, indexed, and integrated into versioned Alembic migrations. Full-text search (tsvector with GIN) and trigram fuzzy matching (`pg_trgm`) were configured and benchmarked. Idempotent bulk loading was implemented and reconciled against 100% of source CSV records with zero duplicates upon repeated execution.

---

## 2. Review of `sql/schema.sql` (Task 1)

An in-depth review of `sql/schema.sql` revealed several architectural gaps and missing specifications:

1. **Missing Required Application Tables:** The original schema was missing operational tables required by the Next.js frontend and auditor workflows:
   - `tender_scores`: Persisted risk score, risk band, model version, component breakdown, and explanations.
   - `score_drivers`: Top 3 SHAP explanation drivers per tender (feature name, direction, magnitude, rank).
   - `users` & `roles`: Role-based access control (RBAC).
   - `investigations`, `investigation_notes`, `evidence`: Auditor triage and workflow management.
   - `audit_log`: Compliance and system audit trail.
2. **Missing Security / Compliance Trigger:** `audit_log` required append-only guarantees. A PL/pgSQL trigger function (`trg_prevent_audit_log_modification`) was created to block `UPDATE` and `DELETE` queries at the database engine level.
3. **Missing Indexing on Filter Dimensions:**
   - Filter dimensions (`tenders.stage`, `tenders.category`, `tenders.bid_opening_date`) were unindexed.
   - Trigram fuzzy search (`pg_trgm`) was missing on `buyers.buyer_name` and `suppliers.supplier_name`.
   - Full-text search GIN index on tender title and description was absent.
4. **Data Contract Alignment:**
   - Reconciled ENUM types (`procurement_method_enum`, `tender_stage_enum`, `payment_mode_enum`, `contract_type_enum`) with clean data values.
   - Added `description TEXT` to `tenders` to facilitate high-speed composite text indexing alongside `title`.

---

## 3. Alembic Migrations & Schema Architecture (Task 2 & 4)

Alembic was initialized with dynamic database resolution:
- **`alembic.ini`**: Configured with standard connection strings and PostgreSQL defaults.
- **`alembic/env.py`**: Configured to dynamically inspect the `DATABASE_URL` environment variable, falling back gracefully to local PostgreSQL or docker-compose configurations.
- **`alembic/versions/0001_initial_schema.py`**: Complete DDL migration encompassing:
  - Extensions: `pgcrypto`, `pg_trgm`.
  - 12 Enums: `procurement_method_enum`, `procurement_category_enum`, `contract_type_enum`, `tender_stage_enum`, `payment_mode_enum`, `milestone_code_enum`, `milestone_type_enum`, `invoice_status_enum`, `risk_band_enum`, `driver_direction_enum`, `investigation_status_enum`, `investigation_priority_enum`.
  - 17 Tables: `buyers`, `tenders`, `items`, `tender_milestones`, `suppliers`, `contracts`, `tender_contract_link`, `invoices`, `invoice_items`, `roles`, `users`, `tender_scores`, `score_drivers`, `investigations`, `investigation_notes`, `evidence`, `audit_log`.
  - Append-only trigger: `trg_audit_log_immutable` on `audit_log`.
  - Specialized Indexes:
    - GIN Full-Text Search: `idx_tenders_fts` on `to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))`.
    - Trigram GIN: `idx_buyers_name_trgm` on `buyers (buyer_name gin_trgm_ops)`, `idx_suppliers_name_trgm`.
    - Filter Indexes: `idx_tenders_stage`, `idx_tenders_category`, `idx_tenders_date_published`, `idx_tenders_bid_opening_date`, `idx_tender_scores_risk_score`, `idx_tender_scores_risk_band`.

---

## 4. Idempotent Bulk Loader & Row-Count Reconciliation (Task 3)

The bulk loader (`src/db/load_postgres.py`) was engineered for high-throughput and idempotency:
- Uses `psycopg2.extras.execute_values` with parameterized chunking (page size 5,000).
- Applies `ON CONFLICT (...) DO UPDATE` for every table, guaranteeing idempotency.
- Handles missing values, NaNs, numpy types, and timezone conversions cleanly.
- Executes automated row-count reconciliation at the end of each run, comparing database record counts against source CSV lengths.

### Row-Count Reconciliation Results

| Table Name | Source File | Source CSV Rows | Database Rows | Difference | Status |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **`buyers`** | `data/processed/buyers.csv` | 101 | 101 | 0 | **MATCH** |
| **`tenders`** | `data/processed/tenders.csv` | 34,232 | 34,232 | 0 | **MATCH** |
| **`items`** | `data/processed/items.csv` | 34,232 | 34,232 | 0 | **MATCH** |
| **`tender_milestones`** | `data/processed/tender_milestones.csv` | 68,464 | 68,464 | 0 | **MATCH** |
| **`tender_scores`** | `data/scored/tenders_scored.csv` | 34,232 | 34,232 | 0 | **MATCH** |
| **`score_drivers`** | `data/scored/tenders_scored.csv` (Top 3 SHAP) | 102,696 | 102,696 | 0 | **MATCH** |
| **TOTAL** | | **273,957** | **273,957** | **0** | **100% RECONCILED** |

### Idempotency Verification
- **Run 1:** Loaded 273,957 rows in 33.59 seconds.
- **Run 2:** Re-ran against the populated database. All row counts remained exactly identical (0 rows duplicated, 0 difference across all tables). Completed in 34.40 seconds.

---

## 5. Docker Compose & Environment Configuration (Task 5)

Created infrastructure deployment files:
- **`docker-compose.yml`**: Defines PostgreSQL 16 container (`procurement_db`) with persistent named volume (`pgdata`), exposed port 5432, and health check (`pg_isready`).
- **`.env.example`**: Standardized environment variables for database credentials, ports, and SQLAlchemy/Alembic connection strings.
- **`.env`**: Local environment configuration mapped for active testing.

---

## 6. Verification Commands & Results

### 1. Alembic Migration Upgrade & Downgrade
```powershell
alembic upgrade head
alembic downgrade base
alembic upgrade head
```
**Result:** Executed cleanly with return code 0. Created all 17 tables, 12 enums, 2 extensions, trigger function, and 30+ indexes.

### 2. Loader CLI Execution
```powershell
python -m src.db.load_postgres
```
**Result:** 273,957 records loaded and reconciled in ~34 seconds. Zero discrepancies.

### 3. Full-Text & Trigram Query Benchmark
```sql
EXPLAIN ANALYZE
SELECT tender_id, title
FROM tenders
WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')) @@ plainto_tsquery('english', 'Dormitory Kamakhya');
```
**Result:** Execution time 0.293 ms (`Bitmap Index Scan on idx_tenders_fts`).
```sql
SELECT buyer_name, similarity(buyer_name, 'Dept of Tourism') AS sml
FROM buyers
WHERE buyer_name % 'Dept of Tourism';
```
**Result:** Matched `Department Of Tourism` with similarity score `0.5833` via `pg_trgm`.

### 4. Integration & Regression Test Suite
```powershell
pytest -v
```
**Result:** 48 passed (7 database integration tests + 41 existing pipeline tests). 0 failures.

---

## 7. Files Touched & Created

| File | Status | Description |
| :--- | :--- | :--- |
| `sql/schema.sql` | Modified | Added missing application tables, filter indexes, FTS GIN index, pg_trgm, and audit_log immutability trigger. |
| `requirements.txt` | Modified | Pinned `SQLAlchemy==2.0.52`, `psycopg2-binary==2.9.12`, `alembic==1.20.0`, `python-dotenv==1.1.1`. |
| `alembic.ini` | Created | Alembic configuration with PostgreSQL connection template. |
| `alembic/env.py` | Created | Dynamic environment-aware migration runner. |
| `alembic/versions/0001_initial_schema.py` | Created | Reversible initial DDL migration script. |
| `src/db/__init__.py` | Created | DB module initialization. |
| `src/db/load_postgres.py` | Created | Idempotent bulk loader with batch upserts and reconciliation. |
| `src/pipeline.py` | Modified | Added `load_db` stage and CLI argument. |
| `docker-compose.yml` | Created | PostgreSQL 16 container definition with health check and volume. |
| `.env.example` | Created | Documented environment variable template. |
| `.env` | Created | Local environment configuration. |
| `tests/test_database.py` | Created | 7 integration tests covering migration, audit trigger, loader, idempotency, and search. |
| `PHASE_4_REPORT.md` | Created | Comprehensive Phase 4 report. |

---

## 8. What Is Still Open

1. **Automated Continuous Ingestion:** Currently, `load_db` is triggered on-demand or as a CLI pipeline stage (`python -m src.pipeline run --stage load_db`). When new tender releases are scraped or downloaded, a webhook or orchestrator (e.g. Airflow or cron job) will trigger ingestion.
2. **Next.js API Routes (Phase 5):** The Next.js frontend can now bind directly to PostgreSQL via Prisma, Drizzle, or raw SQL queries to power the auditor dashboard, investigation case management, full-text tender search, and risk analytics.
