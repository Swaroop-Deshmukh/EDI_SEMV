# Database Architecture, Schema & Migration Guide

This document provides a comprehensive technical reference for the PostgreSQL 16 database supporting the AI Public Procurement Auditor. It details the relational schema, entity relationships, custom PostgreSQL triggers, search indexes, Alembic migration workflows, and idempotent loader mechanics.

---

## 1. Schema Overview & Purpose Groups

The database consists of **23 relational tables** organized into six functional domains:

```text
┌────────────────────────────────────────────────────────────────────────┐
│                      POSTGRESQL 16 PUBLIC SCHEMA                       │
├────────────────────┬────────────────────┬──────────────────────────────┤
│ 1. Core Tender DDL │ 2. Scoring & ML    │ 3. Case & Audit Trail        │
│  - tenders (34.2k) │  - tender_scores   │  - investigations (5)        │
│  - buyers (101)    │  - score_drivers   │  - investigation_notes (5)   │
│  - items (34.2k)   │  - pipeline_runs   │  - evidence (5)              │
│  - milestones(68k) │                    │  - audit_log (Immutable, 29) │
│                    │                    │  - auditor_labels (Immutable)│
├────────────────────┼────────────────────┼──────────────────────────────┤
│ 4. Vendors & Awards│ 5. Auth & RBAC     │ 6. Post-Award & Legacy       │
│  - vendors (9,609) │  - users (4)       │  - contracts (0)             │
│  - awards (24,194) │  - roles (4)       │  - suppliers (0)             │
│  - bids (0)        │                    │  - tender_contract_link (0)  │
│                    │                    │  - invoices / items (0)      │
└────────────────────┴────────────────────┴──────────────────────────────┘
```

---

## 2. Text Entity-Relationship (ER) Diagram

```text
               ┌──────────────┐
               │    BUYERS    │
               │ (101 Rows)   │
               │ PK: buyer_id │
               └──────┬───────┘
                      │ 1
                      │
                      │ N
               ┌──────┴───────┐
               │   TENDERS    │◄───────────────────────────┐
               │(34,232 Rows) │                            │
               │PK: tender_id │                            │
               └──┬───┬───┬───┘                            │
                  │   │   │                                │
        ┌─────────┘   │   └─────────┐                      │
      1 │           1 │           1 │                      │
        │ N           │ N           │ 1                    │
┌───────┴──────┐┌─────┴────────┐┌───┴──────────┐   ┌───────┴──────┐
│    ITEMS     ││  MILESTONES  ││TENDER_SCORES │   │    AWARDS    │
│(34,232 Rows) ││(68,464 Rows) ││(34,232 Rows) │   │(24,194 Rows) │
│ PK: item_id  ││PK:milestone_id│PK: score_id  │   │ PK: award_id │
└──────────────┘└──────────────┘└───┬──────────┘   └───────┬──────┘
                                    │ 1                    │ N
                                    │                      │
                                    │ 3                    │ 1
                                ┌───┴──────────┐   ┌───────┴──────┐
                                │SCORE_DRIVERS │   │   VENDORS    │
                                │(102,696 Rows)│   │ (9,609 Rows) │
                                │PK: driver_id │   │PK: vendor_id │
                                └──────────────┘   └───────┬──────┘
                                                           │ 1
                                                           │
                                                           │ N
                                                   ┌───────┴──────┐
                                                   │     BIDS     │
                                                   │   (0 Rows)   │
                                                   │  PK: bid_id  │
                                                   └──────────────┘

               ┌──────────────┐
               │    ROLES     │
               │  (4 Rows)    │
               │ PK: role_id  │
               └──────┬───────┘
                      │ 1
                      │
                      │ N
               ┌──────┴───────┐
               │    USERS     │
               │  (4 Rows)    │
               │  PK: user_id │
               └──┬───┬───┬───┘
                  │   │   │
        ┌─────────┘   │   └─────────┐
      1 │           1 │           1 │
        │ N           │ N           │ N
┌───────┴──────┐┌─────┴────────┐┌───┴──────────┐
│INVESTIGATIONS││  AUDIT_LOG   ││AUDITOR_LABELS│
│   (5 Rows)   ││  (29 Rows)   ││   (8 Rows)   │
│PK:investig_id││ PK: log_id   ││ PK: label_id │
└───────┬──────┘└──────────────┘└──────────────┘
        │
   ┌────┴────────────────────────┐
 1 │                           1 │
   │ N                           │ N
┌──┴───────────────┐       ┌─────┴────────┐
│INVESTIGATION_NOTE│       │   EVIDENCE   │
│     (5 Rows)     │       │   (5 Rows)   │
│   PK: note_id    │       │PK:evidence_id│
└──────────────────┘       └──────────────┘
```

---

## 3. Detailed Table Definitions by Domain

### 3.1 Domain 1: Procurement Core Tables

#### `tenders` (34,232 Rows)
- **Primary Key:** `tender_id` (UUID, default `gen_random_uuid()`)
- **Foreign Keys:** `buyer_id` references `buyers.buyer_id` ON DELETE CASCADE
- **Columns:**
  - `ocid` (VARCHAR(100), UNIQUE, NOT NULL): Open Contracting Identifier.
  - `source_tender_id` (VARCHAR(100)): Portal reference (e.g. `2020_NHM_17330_1`).
  - `title` (TEXT, NOT NULL): Work or supply title.
  - `description` (TEXT): Detailed tender scope.
  - `stage` (VARCHAR(50)): Procurement stage (`AOC`, `Technical Evaluation`, `To be Opened`).
  - `category` (VARCHAR(50)): Procurement type (`Works`, `Goods`, `Services`).
  - `procurement_method` (VARCHAR(50)): `Open Tender`, `Limited`, `Single`.
  - `estimated_value` (NUMERIC(20, 2)): Pre-tender cost estimate in INR.
  - `number_of_tenderers` (INTEGER): Count of bid submissions.
  - `duration_days` (INTEGER): Validity/submission period in days.
  - `date_published` (TIMESTAMP WITH TIME ZONE): Advertisement timestamp.
  - `bid_opening_date` (TIMESTAMP WITH TIME ZONE): Scheduled bid opening.
  - `fiscal_year` (VARCHAR(20)): Fiscal year of tender notice.
- **Indexes:**
  - `idx_tenders_ocid` ON `ocid` (B-Tree).
  - `idx_tenders_buyer_id` ON `buyer_id` (B-Tree).
  - `idx_tenders_date_published` ON `date_published` (B-Tree).
  - `idx_tenders_category` ON `category` (B-Tree).
  - `idx_tenders_fts` (GIN Full-Text Search on `to_tsvector('english', title || ' ' || description)`).

#### `buyers` (101 Rows)
- **Primary Key:** `buyer_id` (UUID)
- **Columns:** `buyer_name` (VARCHAR(255), UNIQUE), `department_code` (VARCHAR(50)), `country` (VARCHAR(50)).
- **Indexes:** `idx_buyers_name_trgm` (GIN index using `gin_trgm_ops` for fast fuzzy string matching).

#### `items` (34,232 Rows)
- **Primary Key:** `item_id` (UUID)
- **Foreign Key:** `tender_id` references `tenders.tender_id` ON DELETE CASCADE
- **Columns:** `classification_id` (VARCHAR(100)), `classification_scheme` (VARCHAR(50)), `description` (TEXT), `quantity` (NUMERIC(14, 2)).

#### `tender_milestones` (68,464 Rows)
- **Primary Key:** `milestone_id` (UUID)
- **Foreign Key:** `tender_id` references `tenders.tender_id` ON DELETE CASCADE
- **Columns:** `milestone_type` (VARCHAR(50), `BID_OPENING` or `SUBMISSION_DEADLINE`), `title` (VARCHAR(255)), `scheduled_date` (TIMESTAMP WITH TIME ZONE).

---

### 3.2 Domain 2: Forensic Scoring & Explainability Tables

#### `tender_scores` (34,232 Rows)
- **Primary Key:** `score_id` (UUID)
- **Foreign Key:** `tender_id` references `tenders.tender_id` ON DELETE CASCADE (UNIQUE constraint)
- **Columns:**
  - `risk_score` (FLOAT, NOT NULL): Composite score between 0.0 and 100.0.
  - `risk_band` (VARCHAR(20), NOT NULL): Enum check `('Low', 'Medium', 'High', 'Critical')`.
  - `model_version` (VARCHAR(50)): e.g. `'1.0.0'`.
  - `score_ml_component` (FLOAT): Isolation Forest normalized sub-score (0–100).
  - `score_competition_component` (FLOAT): Single bidder / competition sub-score (0–100).
  - `score_timing_component` (FLOAT): Window duration & weekend timing sub-score (0–100).
  - `score_forensic_component` (FLOAT): Benford & contract splitting sub-score (0–100).
  - `red_flags` (TEXT): Semicolon-delimited flag tokens.
  - `audit_explanation` (TEXT): Natural language explanation.
  - `scored_at` (TIMESTAMP WITH TIME ZONE, default `NOW()`).
- **Indexes:** `idx_tender_scores_risk_band` ON `risk_band`, `idx_tender_scores_risk_score` ON `risk_score`.

#### `score_drivers` (102,696 Rows)
- **Primary Key:** `driver_id` (UUID)
- **Foreign Key:** `tender_id` references `tenders.tender_id` ON DELETE CASCADE
- **Columns:**
  - `feature_name` (VARCHAR(100), NOT NULL): e.g. `is_rushed_submission`.
  - `contribution_score` (FLOAT, NOT NULL): Shapley value magnitude.
  - `direction` (VARCHAR(30)): `'increases_anomaly_risk'` or `'decreases_anomaly_risk'`.
  - `rank` (INTEGER, NOT NULL): Integer 1, 2, or 3.
  - `human_description` (TEXT): e.g. *"Rushed Submission Window (< 7 Days)"*.
- **Index:** `idx_score_drivers_tender_id` ON `tender_id`.

---

### 3.3 Domain 3: Vendor & Contract Award Intelligence

#### `vendors` (9,609 Rows)
- **Primary Key:** `vendor_id` (UUID)
- **Columns:**
  - `raw_name` (TEXT, NOT NULL): Un-normalized legal string.
  - `normalized_name` (TEXT, NOT NULL, INDEXED): Corporate suffixes stripped and uppercase.
  - `match_confidence` (FLOAT, default 1.0): Confidence score from entity resolver.
  - `tax_id` (VARCHAR(50)): PAN / GSTIN / CIN (when available).
  - `external_supplier_id` (VARCHAR(100), INDEXED): Master World Bank vendor ID.
  - `source` (VARCHAR(50), default `'world_bank'`): Ingestion source.

#### `awards` (24,194 Rows)
- **Primary Key:** `award_id` (UUID)
- **Foreign Keys:**
  - `tender_id` references `tenders.tender_id` ON DELETE SET NULL (nullable for unlinked awards).
  - `vendor_id` references `vendors.vendor_id` ON DELETE CASCADE.
- **Columns:**
  - `award_reference` (VARCHAR(255), INDEXED): WB Contract Number or State Contract Ref.
  - `contract_description` (TEXT): Award scope.
  - `award_date` (DATE): Contract execution date.
  - `award_amount` (NUMERIC(20, 2)): Original award currency amount.
  - `currency` (VARCHAR(10), default `'USD'`).
  - `award_amount_inr` (NUMERIC(20, 2)): Standardized converted value in INR.
  - `match_type` (VARCHAR(50)): `'deterministic_exact'`, `'step_id_token'`, or `'unmatched'`.
  - `match_score` (FLOAT): 1.0 for exact matches, 0.0 for unmatched.
  - `source` (VARCHAR(50)): e.g. `'world_bank'`.
  - `raw_data` (JSONB): Metadata payload containing project IDs and review types.

#### `bids` (0 Rows, Schema Ready)
- **Primary Key:** `bid_id` (UUID)
- **Foreign Keys:** `tender_id` $\rightarrow$ `tenders`, `vendor_id` $\rightarrow$ `vendors`.
- **Columns:** `bid_amount`, `bid_rank` (1=L1, 2=L2), `is_winning_bid` (Boolean), `technical_score`, `source`.

---

### 3.4 Domain 4: Case Management, Labels & Immutable Audit Trails

#### `investigations` (5 Rows)
- **Primary Key:** `investigation_id` (UUID)
- **Foreign Keys:** `tender_id` $\rightarrow$ `tenders`, `opened_by` $\rightarrow$ `users`, `assigned_to` $\rightarrow$ `users`.
- **Columns:** `title`, `status` (`'OPEN'`, `'UNDER_REVIEW'`, `'ESCALATED'`, `'CLOSED'`), `priority` (`'LOW'`, `'MEDIUM'`, `'HIGH'`, `'CRITICAL'`), `summary`, `finding_summary`, `created_at`, `updated_at`.

#### `audit_log` (29 Rows, Append-Only)
- **Primary Key:** `log_id` (UUID)
- **Foreign Key:** `user_id` $\rightarrow$ `users` (ON DELETE SET NULL)
- **Columns:** `action` (VARCHAR(50)), `entity_type` (VARCHAR(50)), `entity_id` (VARCHAR(100)), `changes` (JSONB), `created_at` (TIMESTAMP WITH TIME ZONE, default `NOW()`).
- **PostgreSQL Trigger:** `trg_audit_log_append_only`
  ```sql
  CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
  RETURNS TRIGGER AS $$
  BEGIN
      RAISE EXCEPTION 'audit_log is append-only. UPDATE and DELETE statements are prohibited.';
  END;
  $$ LANGUAGE plpgsql;

  CREATE TRIGGER trg_audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_modification();
  ```

#### `auditor_labels` (8 Rows, Append-Only)
- **Primary Key:** `label_id` (UUID)
- **Foreign Keys:** `tender_id` $\rightarrow$ `tenders`, `user_id` $\rightarrow$ `users`.
- **Columns:**
  - `disposition` (VARCHAR(50), CHECK constraint: `disposition IN ('Confirmed Issue', 'False Positive', 'Needs Info')`).
  - `user_email` (VARCHAR(255)).
  - `reason` (TEXT), `notes` (TEXT), `metadata` (JSONB).
  - `created_at` (TIMESTAMP WITH TIME ZONE, default `NOW()`).
- **PostgreSQL Trigger:** `trg_auditor_labels_immutable` prohibits all `UPDATE` and `DELETE` operations via SQL exception `P0001`.

---

## 4. Alembic Migrations

Alembic migrations live in [`alembic/versions/`](file:///c:/MY_DATA/EDI_SEMV/alembic/versions/) and are configured via [`alembic.ini`](file:///c:/MY_DATA/EDI_SEMV/alembic.ini).

### 4.1 Chronological Migration History

| Revision ID | File Name | What It Adds to the Database |
|---|---|---|
| `0001_initial_schema` | [`alembic/versions/0001_initial_schema.py`](file:///c:/MY_DATA/EDI_SEMV/alembic/versions/0001_initial_schema.py) | Full core procurement schema: `buyers`, `tenders`, `items`, `tender_milestones`, `tender_scores`, `score_drivers`, `investigations`, `investigation_notes`, `evidence`, `users`, `roles`, and the immutable `audit_log` trigger. Seeds the 4 initial user roles and preseeded admin accounts. |
| `0002_pipeline_runs` | [`alembic/versions/0002_pipeline_runs.py`](file:///c:/MY_DATA/EDI_SEMV/alembic/versions/0002_pipeline_runs.py) | Adds table `pipeline_runs` to record scheduled and manual model scoring runs, run statuses, duration metrics, and error logs. |
| `0003_vendors_awards_bids` | [`alembic/versions/0003_vendors_awards_bids.py`](file:///c:/MY_DATA/EDI_SEMV/alembic/versions/0003_vendors_awards_bids.py) | Adds Phase 9 tables: `vendors`, `awards`, and `bids` with foreign key indexes and `source` discriminator columns. |
| `0004_auditor_labels` | [`alembic/versions/0004_auditor_labels.py`](file:///c:/MY_DATA/EDI_SEMV/alembic/versions/0004_auditor_labels.py) | Adds Phase 10 table `auditor_labels` with disposition check constraint and native append-only trigger `trg_auditor_labels_immutable`. |

---

### 4.2 Exact Commands to Manage Migrations

All commands run against the database specified in `.env` (`DATABASE_URL`):

```bash
# 1. Check current database migration state
alembic current

# 2. View migration history
alembic history --verbose

# 3. Apply all pending migrations to head
alembic upgrade head

# 4. Create a new migration after editing backend/db/models.py
alembic revision -m "add_contractor_blacklists"

# 5. Roll back exactly one migration step
alembic downgrade -1

# 6. Roll back to a specific revision
alembic downgrade 0002_pipeline_runs
```

---

## 5. How Database Loaders Work and Prevent Duplicates

The project provides two production loaders under `src/db/`:

### 5.1 `src/db/load_postgres.py` (Idempotent Tender Seeder)
- **Function:** `load_all(database_url, processed_dir, scored_dir, batch_size=5000)`
- **Mechanism:** Implements PostgreSQL `ON CONFLICT DO UPDATE` (upsert) using `psycopg2.extras.execute_values`:
  ```sql
  INSERT INTO tenders (tender_id, ocid, title, estimated_value, ...)
  VALUES %s
  ON CONFLICT (tender_id) DO UPDATE SET
      ocid = EXCLUDED.ocid,
      title = EXCLUDED.title,
      estimated_value = EXCLUDED.estimated_value,
      ...;
  ```
- **Value Cleaning (`clean_row_values`):** Pre-converts NaN floats and NumPy scalar integers to native Python `None` or `int` to prevent database serialization errors.
- **Verification Guarantee:** Reconciles 100% of rows against source CSVs (`reconcile_row_counts`).

### 5.2 `src/db/load_awards_and_vendors.py` (Award & Vendor Seeder)
- **Function:** `load_worldbank_awards_and_vendors()`
- **Mechanism:**
  1. Queries all pre-existing `normalized_name` records from `vendors` into an in-memory hash map (`vendor_id_map`). New vendors are checked against this map before insertion.
  2. Queries all existing `award_reference` strings from `awards` into a Python `set`.
  3. Skips rows where `Borrower Contract Reference Number` already exists in `existing_award_refs`, guaranteeing zero duplicate award records on subsequent runs.

---

Proceed to [`05_ML_AND_SCORING.md`](file:///c:/MY_DATA/EDI_SEMV/docs/guide/05_ML_AND_SCORING.md) for the mathematical formulation of forensic features, Benford's Law, contract splitting, and SHAP explainability.
