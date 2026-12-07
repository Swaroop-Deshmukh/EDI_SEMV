-- =============================================================
-- schema.sql
-- AI Public Procurement Auditor — PostgreSQL Database Schema
-- =============================================================
-- Source datasets : TED (India OCDS export) + World Bank JSONL
-- Row counts      : 34,232 tenders across FY2016–FY2022
-- Author          : Data Engineering & System Architecture
-- Notes:
--   • UUIDs are used as primary keys throughout (gen_random_uuid()).
--   • ocid / tender_id / ocds_release_id are retained as UNIQUE
--     text columns for traceability back to raw OCDS sources.
--   • All ENUMs are defined as PostgreSQL custom types for safety.
--   • Indexes cover common filter dimensions (buyer, status, date,
--     category, risk score).
--   • Full-text search (tsvector + GIN) enabled on title & description.
--   • pg_trgm enabled for fuzzy buyer and supplier search.
--   • audit_log is strictly append-only (UPDATE/DELETE blocked via trigger).
-- =============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;


-- =============================================================
-- ENUM TYPES
-- =============================================================

CREATE TYPE procurement_method_enum AS ENUM (
    'Open Tender',
    'Limited',
    'Open Limited',
    'Single',
    'Auction',
    'Global Tenders',
    'Unknown'
);

CREATE TYPE procurement_category_enum AS ENUM (
    'Goods',
    'Services',
    'Works'
);

CREATE TYPE contract_type_enum AS ENUM (
    'Buy',
    'Works',
    'Supply',
    'Fixed-rate',
    'Lump-sum',
    'Item Rate',
    'Item Wise',
    'Percentage',
    'Piece-work',
    'Turn-key',
    'Multi-stage',
    'Empanelment',
    'QCBS',
    'EOI',
    'Tender cum Auction',
    'PPP-BoT-Annuity',
    'Other'
);

CREATE TYPE tender_stage_enum AS ENUM (
    'To be Opened',
    'Bid Opening',
    'Technical Bid Opening',
    'Financial Bid Opening',
    'Technical Evaluation',
    'Financial Evaluation',
    'Evaluation',
    'AOC',
    'Retender',
    'Cancelled',
    'Unknown'
);

CREATE TYPE payment_mode_enum AS ENUM (
    'Online',
    'Offline',
    'Both',
    'Both(Online/Offline)',
    'Not Applicable'
);

CREATE TYPE milestone_code_enum AS ENUM (
    'PreBid Meeting Date',
    'Other'
);

CREATE TYPE milestone_type_enum AS ENUM (
    'assessment',
    'delivery',
    'other'
);

CREATE TYPE invoice_status_enum AS ENUM (
    'pending',
    'processed',
    'verified',
    'rejected'
);

CREATE TYPE risk_band_enum AS ENUM (
    'Low',
    'Medium',
    'High',
    'Critical'
);

CREATE TYPE driver_direction_enum AS ENUM (
    'increases_anomaly_risk',
    'reduces_anomaly_risk'
);

CREATE TYPE investigation_status_enum AS ENUM (
    'Open',
    'In Review',
    'Under Investigation',
    'Resolved - False Positive',
    'Resolved - Action Taken',
    'Escalated',
    'Closed'
);

CREATE TYPE investigation_priority_enum AS ENUM (
    'Low',
    'Medium',
    'High',
    'Urgent'
);


-- =============================================================
-- TABLE: buyers
-- Procuring entities / government departments
-- =============================================================

CREATE TABLE buyers (
    buyer_id        UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_name      TEXT            NOT NULL,
    department_code TEXT,
    country         TEXT            DEFAULT 'India',
    created_at      TIMESTAMPTZ     DEFAULT NOW(),

    CONSTRAINT uq_buyers_name UNIQUE (buyer_name)
);

COMMENT ON TABLE  buyers                IS 'Procuring entities / government departments.';
COMMENT ON COLUMN buyers.department_code IS 'Extracted department code from tender_id (e.g. DOT, PWD, SWD).';


-- =============================================================
-- TABLE: tenders
-- Central fact table. One row per OCDS release / procurement notice.
-- =============================================================

CREATE TABLE tenders (
    tender_id           UUID                    PRIMARY KEY DEFAULT gen_random_uuid(),

    -- OCDS traceability keys
    ocid                TEXT                    NOT NULL,
    ocds_release_id     TEXT                    NOT NULL,
    source_tender_id    TEXT                    NOT NULL,

    -- Buyer reference
    buyer_id            UUID                    NOT NULL
                            REFERENCES buyers(buyer_id) ON DELETE RESTRICT,

    -- Tender descriptors
    title               TEXT,
    description         TEXT,                               -- populated from line item / classification
    stage               tender_stage_enum       DEFAULT 'Unknown',
    procurement_method  procurement_method_enum DEFAULT 'Unknown',
    category            procurement_category_enum,
    contract_type       contract_type_enum      DEFAULT 'Other',
    fiscal_year         TEXT,
    payment_mode        payment_mode_enum,
    external_reference  TEXT,

    -- Numeric / financial
    estimated_value     NUMERIC(20, 2),
    number_of_tenderers INTEGER CHECK (number_of_tenderers >= 0),
    duration_days       INTEGER CHECK (duration_days > 0),

    -- Flags
    allow_two_stage     BOOLEAN                 DEFAULT FALSE,
    allow_preferential  BOOLEAN                 DEFAULT FALSE,
    multi_currency      BOOLEAN                 DEFAULT FALSE,

    -- Dates
    date_published      TIMESTAMPTZ,
    bid_opening_date    TIMESTAMPTZ,

    -- Metadata
    submission_method   TEXT,
    source_file         TEXT,
    created_at          TIMESTAMPTZ             DEFAULT NOW(),

    CONSTRAINT uq_tenders_ocid         UNIQUE (ocid),
    CONSTRAINT uq_tenders_release_id   UNIQUE (ocds_release_id),
    CONSTRAINT uq_tenders_source_id    UNIQUE (source_tender_id)
);

COMMENT ON TABLE  tenders                  IS 'Central procurement notice fact table. One row per OCDS release.';
COMMENT ON COLUMN tenders.estimated_value  IS 'Estimated contract value in INR from tender_value_amount.';
COMMENT ON COLUMN tenders.number_of_tenderers IS 'Number of bids received. 0 or 1 is an anomaly signal.';


-- =============================================================
-- TABLE: items
-- Procurement classification / line-item categories
-- =============================================================

CREATE TABLE items (
    item_id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id       UUID        NOT NULL
                        REFERENCES tenders(tender_id) ON DELETE CASCADE,
    description     TEXT        NOT NULL,
    category        TEXT,
    unit_price      NUMERIC(20, 2),
    quantity        NUMERIC(15, 4),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE items IS 'Procurement line-item classification per tender.';


-- =============================================================
-- TABLE: tender_milestones
-- Key procurement dates / milestones per tender
-- =============================================================

CREATE TABLE tender_milestones (
    milestone_id    UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id       UUID                NOT NULL
                        REFERENCES tenders(tender_id) ON DELETE CASCADE,
    code            milestone_code_enum DEFAULT 'Other',
    type            milestone_type_enum DEFAULT 'other',
    title           TEXT,
    due_date        DATE,
    created_at      TIMESTAMPTZ         DEFAULT NOW()
);


-- =============================================================
-- TABLE: suppliers
-- Master vendor and contractor registry
-- =============================================================

CREATE TABLE suppliers (
    supplier_id     VARCHAR(50)     PRIMARY KEY,
    supplier_name   VARCHAR(255)    NOT NULL,
    country         VARCHAR(100),
    country_code    VARCHAR(10),
    source_dataset  VARCHAR(50)     NOT NULL DEFAULT 'World Bank IPF',
    created_at      TIMESTAMPTZ     DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     DEFAULT NOW()
);


-- =============================================================
-- TABLE: contracts
-- Formal contract awards
-- =============================================================

CREATE TABLE contracts (
    contract_id                         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    wb_contract_number                  VARCHAR(50)     NOT NULL,
    project_id                          VARCHAR(20)     NOT NULL,
    project_name                        VARCHAR(255)    NOT NULL,
    project_global_practice             VARCHAR(100),
    procurement_category                VARCHAR(50)     NOT NULL,
    procurement_method                  VARCHAR(100)    NOT NULL,
    contract_description                TEXT            NOT NULL,
    borrower_contract_reference_number  VARCHAR(255),
    contract_signing_date               DATE,
    supplier_id                         VARCHAR(50)
                                            REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
    contract_amount_usd                 NUMERIC(20, 2)  NOT NULL,
    review_type                         VARCHAR(20),
    calendar_year                       INTEGER,
    borrower_country                    VARCHAR(100)    NOT NULL,
    borrower_country_code               VARCHAR(10)     NOT NULL,
    source_file                         VARCHAR(150)    NOT NULL,
    created_at                          TIMESTAMPTZ     DEFAULT NOW(),
    updated_at                          TIMESTAMPTZ     DEFAULT NOW()
);


-- =============================================================
-- TABLE: tender_contract_link
-- Cross-dataset linkage between TED tenders and WB contracts
-- =============================================================

CREATE TABLE tender_contract_link (
    link_id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id           UUID            NOT NULL
                            REFERENCES tenders(tender_id) ON DELETE RESTRICT,
    contract_id         UUID            NOT NULL
                            REFERENCES contracts(contract_id) ON DELETE RESTRICT,
    confidence_level    VARCHAR(10)     NOT NULL,
    match_method        VARCHAR(50)     NOT NULL,
    matched_reference   VARCHAR(255)    NOT NULL,
    created_at          TIMESTAMPTZ     DEFAULT NOW(),

    CONSTRAINT uq_tender_contract_link UNIQUE (tender_id, contract_id)
);


-- =============================================================
-- TABLE: invoices & invoice_items (Forward-declared for OCR module)
-- =============================================================

CREATE TABLE invoices (
    invoice_id          UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id         UUID                REFERENCES contracts(contract_id) ON DELETE RESTRICT,
    supplier_id         VARCHAR(50)         REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
    tender_id           UUID                REFERENCES tenders(tender_id) ON DELETE SET NULL,
    invoice_number      VARCHAR(100)        NOT NULL,
    invoice_date        DATE,
    total_amount        NUMERIC(20, 2)      NOT NULL,
    currency            VARCHAR(10)         NOT NULL DEFAULT 'INR',
    ocr_confidence      NUMERIC(5, 4)       CHECK (ocr_confidence BETWEEN 0 AND 1),
    source_file         VARCHAR(255)        NOT NULL,
    created_at          TIMESTAMPTZ         DEFAULT NOW(),
    updated_at          TIMESTAMPTZ         DEFAULT NOW()
);

CREATE TABLE invoice_items (
    invoice_item_id     UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id          UUID            NOT NULL
                            REFERENCES invoices(invoice_id) ON DELETE CASCADE,
    item_id             UUID            REFERENCES items(item_id) ON DELETE SET NULL,
    line_number         INTEGER         NOT NULL,
    description         TEXT            NOT NULL,
    quantity            NUMERIC(15, 3),
    unit_price          NUMERIC(20, 2),
    total_price         NUMERIC(20, 2)  NOT NULL,
    ocr_confidence      NUMERIC(5, 4)   CHECK (ocr_confidence BETWEEN 0 AND 1),
    created_at          TIMESTAMPTZ     DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     DEFAULT NOW()
);


-- =============================================================
-- TABLE: roles & users (Access Control & Auditing)
-- =============================================================

CREATE TABLE roles (
    role_id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    role_name       VARCHAR(50)     NOT NULL UNIQUE,
    description     TEXT,
    permissions     JSONB           NOT NULL DEFAULT '[]'::jsonb,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    user_id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255)    NOT NULL UNIQUE,
    password_hash   VARCHAR(255)    NOT NULL,
    full_name       VARCHAR(255)    NOT NULL,
    role_id         UUID            NOT NULL
                        REFERENCES roles(role_id) ON DELETE RESTRICT,
    department      VARCHAR(255),
    is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);


-- =============================================================
-- TABLE: tender_scores
-- Persisted risk scores, calibrated risk bands, and model provenance
-- =============================================================

CREATE TABLE tender_scores (
    score_id                    UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id                   UUID            NOT NULL
                                    REFERENCES tenders(tender_id) ON DELETE CASCADE,
    risk_score                  NUMERIC(5, 2)   NOT NULL,
    risk_band                   risk_band_enum  NOT NULL,
    model_version               VARCHAR(50)     NOT NULL,
    scored_at                   TIMESTAMPTZ     NOT NULL DEFAULT NOW(),

    -- Sub-component breakdown scores
    score_ml_component          NUMERIC(5, 2),
    score_competition_component NUMERIC(5, 2),
    score_timing_component      NUMERIC(5, 2),
    score_forensic_component    NUMERIC(5, 2),

    -- Explanations & metadata
    red_flags                   TEXT,
    audit_explanation           TEXT,
    shap_drivers_raw            JSONB,
    created_at                  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_tender_scores_tender_version UNIQUE (tender_id, model_version)
);

COMMENT ON TABLE  tender_scores             IS 'Evaluated risk scores and calibrated risk bands per tender.';
COMMENT ON COLUMN tender_scores.risk_score  IS 'Composite risk indicator score (0-100 scale).';
COMMENT ON COLUMN tender_scores.risk_band   IS 'Calibrated risk band (Low, Medium, High, Critical).';


-- =============================================================
-- TABLE: score_drivers
-- Individual SHAP and heuristic features driving anomaly scores
-- =============================================================

CREATE TABLE score_drivers (
    driver_id       UUID                    PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id       UUID                    NOT NULL
                        REFERENCES tenders(tender_id) ON DELETE CASCADE,
    feature         VARCHAR(100)            NOT NULL,
    direction       driver_direction_enum   NOT NULL,
    magnitude       NUMERIC(10, 4)          NOT NULL,
    rank            INTEGER                 NOT NULL CHECK (rank BETWEEN 1 AND 10),
    feature_name    VARCHAR(255),
    created_at      TIMESTAMPTZ             NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_score_drivers_tender_rank UNIQUE (tender_id, rank)
);

COMMENT ON TABLE score_drivers IS 'Ranked SHAP explanation drivers contributing to tender anomaly scores.';


-- =============================================================
-- TABLE: investigations & investigation_notes & evidence
-- Auditor workflow management
-- =============================================================

CREATE TABLE investigations (
    investigation_id    UUID                        PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id           UUID                        NOT NULL
                            REFERENCES tenders(tender_id) ON DELETE RESTRICT,
    title               VARCHAR(255)                NOT NULL,
    status              investigation_status_enum   NOT NULL DEFAULT 'Open',
    priority            investigation_priority_enum NOT NULL DEFAULT 'Medium',
    assigned_to         UUID
                            REFERENCES users(user_id) ON DELETE SET NULL,
    opened_by           UUID
                            REFERENCES users(user_id) ON DELETE SET NULL,
    summary             TEXT,
    finding_summary     TEXT,
    created_at          TIMESTAMPTZ                 NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ                 NOT NULL DEFAULT NOW()
);

CREATE TABLE investigation_notes (
    note_id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    investigation_id    UUID            NOT NULL
                            REFERENCES investigations(investigation_id) ON DELETE CASCADE,
    author_id           UUID
                            REFERENCES users(user_id) ON DELETE SET NULL,
    note_text           TEXT            NOT NULL,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE TABLE evidence (
    evidence_id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    investigation_id    UUID            NOT NULL
                            REFERENCES investigations(investigation_id) ON DELETE CASCADE,
    file_name           VARCHAR(255)    NOT NULL,
    file_path           TEXT            NOT NULL,
    file_size_bytes     BIGINT,
    mime_type           VARCHAR(100),
    description         TEXT,
    uploaded_by         UUID
                            REFERENCES users(user_id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);


-- =============================================================
-- TABLE: audit_log (APPEND-ONLY)
-- Immutable audit log for security, access tracing and compliance
-- =============================================================

CREATE TABLE audit_log (
    log_id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID            REFERENCES users(user_id) ON DELETE SET NULL,
    action          VARCHAR(100)    NOT NULL,
    entity_type     VARCHAR(100)    NOT NULL,
    entity_id       VARCHAR(255)    NOT NULL,
    changes         JSONB,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- Trigger function to prohibit any UPDATE or DELETE on audit_log
CREATE OR REPLACE FUNCTION trg_prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_log is append-only: % operations are prohibited', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_log_immutable
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW
EXECUTE FUNCTION trg_prevent_audit_log_modification();


-- =============================================================
-- INDEXES
-- =============================================================

-- buyers (Exact & fuzzy search via pg_trgm)
CREATE INDEX idx_buyers_name                ON buyers (buyer_name);
CREATE INDEX idx_buyers_name_trgm           ON buyers USING gin (buyer_name gin_trgm_ops);

-- suppliers (Exact & fuzzy search via pg_trgm)
CREATE INDEX idx_suppliers_name             ON suppliers (supplier_name);
CREATE INDEX idx_suppliers_name_trgm        ON suppliers USING gin (supplier_name gin_trgm_ops);
CREATE INDEX idx_suppliers_country          ON suppliers (country_code);

-- tenders (FKs + common filtering dimensions: buyer, status, date, category)
CREATE INDEX idx_tenders_buyer_id           ON tenders (buyer_id);
CREATE INDEX idx_tenders_ocid               ON tenders (ocid);
CREATE INDEX idx_tenders_source_id          ON tenders (source_tender_id);
CREATE INDEX idx_tenders_stage              ON tenders (stage);
CREATE INDEX idx_tenders_category           ON tenders (category);
CREATE INDEX idx_tenders_proc_method        ON tenders (procurement_method);
CREATE INDEX idx_tenders_fiscal_year        ON tenders (fiscal_year);
CREATE INDEX idx_tenders_date_published     ON tenders (date_published);
CREATE INDEX idx_tenders_bid_opening_date   ON tenders (bid_opening_date);
CREATE INDEX idx_tenders_ext_ref            ON tenders (external_reference);
CREATE INDEX idx_tenders_num_tenderers      ON tenders (number_of_tenderers);

-- tenders full-text search (GIN index on title + description)
CREATE INDEX idx_tenders_fts                ON tenders USING gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')));

-- items
CREATE INDEX idx_items_tender_id            ON items (tender_id);

-- tender_milestones
CREATE INDEX idx_milestones_tender_id       ON tender_milestones (tender_id);

-- contracts & linkages
CREATE INDEX idx_contracts_wb_number        ON contracts (wb_contract_number);
CREATE INDEX idx_contracts_supplier_id      ON contracts (supplier_id);
CREATE INDEX idx_contracts_borrower_ref     ON contracts (borrower_contract_reference_number);
CREATE INDEX idx_contracts_project_id       ON contracts (project_id);
CREATE INDEX idx_tcl_tender_id              ON tender_contract_link (tender_id);
CREATE INDEX idx_tcl_contract_id            ON tender_contract_link (contract_id);

-- invoices
CREATE INDEX idx_invoices_contract_id       ON invoices (contract_id);
CREATE INDEX idx_invoices_supplier_id       ON invoices (supplier_id);
CREATE INDEX idx_invoices_tender_id         ON invoices (tender_id);
CREATE INDEX idx_inv_items_invoice_id       ON invoice_items (invoice_id);
CREATE INDEX idx_inv_items_item_id          ON invoice_items (item_id);

-- tender_scores (Common filter: risk score, risk band, scored date)
CREATE INDEX idx_tender_scores_tender_id    ON tender_scores (tender_id);
CREATE INDEX idx_tender_scores_risk_score   ON tender_scores (risk_score);
CREATE INDEX idx_tender_scores_risk_band    ON tender_scores (risk_band);
CREATE INDEX idx_tender_scores_scored_at    ON tender_scores (scored_at);

-- score_drivers
CREATE INDEX idx_score_drivers_tender_id    ON score_drivers (tender_id);
CREATE INDEX idx_score_drivers_rank         ON score_drivers (rank);

-- investigations
CREATE INDEX idx_investigations_tender_id   ON investigations (tender_id);
CREATE INDEX idx_investigations_status      ON investigations (status);
CREATE INDEX idx_investigations_priority    ON investigations (priority);
CREATE INDEX idx_investigations_assigned_to ON investigations (assigned_to);

-- notes & evidence
CREATE INDEX idx_inv_notes_investigation_id ON investigation_notes (investigation_id);
CREATE INDEX idx_evidence_investigation_id  ON evidence (investigation_id);

-- audit_log
CREATE INDEX idx_audit_log_user_id          ON audit_log (user_id);
CREATE INDEX idx_audit_log_entity           ON audit_log (entity_type, entity_id);
CREATE INDEX idx_audit_log_created_at       ON audit_log (created_at);

-- =============================================================
-- END OF SCHEMA
-- =============================================================
