"""Initial procurement schema with application tables, indexes, and triggers

Revision ID: 0001_initial_schema
Revises: 
Create Date: 2026-10-20 13:52:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Extensions
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto;")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")

    # 2. Enum Types
    op.execute("""
    DO $$ BEGIN
        CREATE TYPE procurement_method_enum AS ENUM (
            'Open Tender', 'Limited', 'Open Limited', 'Single', 'Auction', 'Global Tenders', 'Unknown'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE procurement_category_enum AS ENUM (
            'Goods', 'Services', 'Works'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE contract_type_enum AS ENUM (
            'Buy', 'Works', 'Supply', 'Fixed-rate', 'Lump-sum', 'Item Rate', 'Item Wise',
            'Percentage', 'Piece-work', 'Turn-key', 'Multi-stage', 'Empanelment', 'QCBS',
            'EOI', 'Tender cum Auction', 'PPP-BoT-Annuity', 'Other'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE tender_stage_enum AS ENUM (
            'To be Opened', 'Bid Opening', 'Technical Bid Opening', 'Financial Bid Opening',
            'Technical Evaluation', 'Financial Evaluation', 'Evaluation', 'AOC', 'Retender',
            'Cancelled', 'Unknown'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE payment_mode_enum AS ENUM (
            'Online', 'Offline', 'Both', 'Both(Online/Offline)', 'Not Applicable'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE milestone_code_enum AS ENUM (
            'PreBid Meeting Date', 'Other'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE milestone_type_enum AS ENUM (
            'assessment', 'delivery', 'other'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE invoice_status_enum AS ENUM (
            'pending', 'processed', 'verified', 'rejected'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE risk_band_enum AS ENUM (
            'Low', 'Medium', 'High', 'Critical'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE driver_direction_enum AS ENUM (
            'increases_anomaly_risk', 'reduces_anomaly_risk'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE investigation_status_enum AS ENUM (
            'Open', 'In Review', 'Under Investigation', 'Resolved - False Positive',
            'Resolved - Action Taken', 'Escalated', 'Closed'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    op.execute("""
    DO $$ BEGIN
        CREATE TYPE investigation_priority_enum AS ENUM (
            'Low', 'Medium', 'High', 'Urgent'
        );
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
    """)

    # 3. Tables
    # buyers
    op.execute("""
    CREATE TABLE IF NOT EXISTS buyers (
        buyer_id        UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        buyer_name      TEXT            NOT NULL,
        department_code TEXT,
        country         TEXT            DEFAULT 'India',
        created_at      TIMESTAMPTZ     DEFAULT NOW(),
        CONSTRAINT uq_buyers_name UNIQUE (buyer_name)
    );
    """)

    # tenders
    op.execute("""
    CREATE TABLE IF NOT EXISTS tenders (
        tender_id           UUID                    PRIMARY KEY DEFAULT gen_random_uuid(),
        ocid                TEXT                    NOT NULL,
        ocds_release_id     TEXT                    NOT NULL,
        source_tender_id    TEXT                    NOT NULL,
        buyer_id            UUID                    NOT NULL REFERENCES buyers(buyer_id) ON DELETE RESTRICT,
        title               TEXT,
        description         TEXT,
        stage               tender_stage_enum       DEFAULT 'Unknown',
        procurement_method  procurement_method_enum DEFAULT 'Unknown',
        category            procurement_category_enum,
        contract_type       contract_type_enum      DEFAULT 'Other',
        fiscal_year         TEXT,
        payment_mode        payment_mode_enum,
        external_reference  TEXT,
        estimated_value     NUMERIC(20, 2),
        number_of_tenderers INTEGER CHECK (number_of_tenderers >= 0),
        duration_days       INTEGER CHECK (duration_days > 0),
        allow_two_stage     BOOLEAN                 DEFAULT FALSE,
        allow_preferential  BOOLEAN                 DEFAULT FALSE,
        multi_currency      BOOLEAN                 DEFAULT FALSE,
        date_published      TIMESTAMPTZ,
        bid_opening_date    TIMESTAMPTZ,
        submission_method   TEXT,
        source_file         TEXT,
        created_at          TIMESTAMPTZ             DEFAULT NOW(),
        CONSTRAINT uq_tenders_ocid         UNIQUE (ocid),
        CONSTRAINT uq_tenders_release_id   UNIQUE (ocds_release_id),
        CONSTRAINT uq_tenders_source_id    UNIQUE (source_tender_id)
    );
    """)

    # items
    op.execute("""
    CREATE TABLE IF NOT EXISTS items (
        item_id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
        tender_id       UUID        NOT NULL REFERENCES tenders(tender_id) ON DELETE CASCADE,
        description     TEXT        NOT NULL,
        category        TEXT,
        unit_price      NUMERIC(20, 2),
        quantity        NUMERIC(15, 4),
        created_at      TIMESTAMPTZ DEFAULT NOW()
    );
    """)

    # tender_milestones
    op.execute("""
    CREATE TABLE IF NOT EXISTS tender_milestones (
        milestone_id    UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
        tender_id       UUID                NOT NULL REFERENCES tenders(tender_id) ON DELETE CASCADE,
        code            milestone_code_enum DEFAULT 'Other',
        type            milestone_type_enum DEFAULT 'other',
        title           TEXT,
        due_date        DATE,
        created_at      TIMESTAMPTZ         DEFAULT NOW()
    );
    """)

    # suppliers
    op.execute("""
    CREATE TABLE IF NOT EXISTS suppliers (
        supplier_id     VARCHAR(50)     PRIMARY KEY,
        supplier_name   VARCHAR(255)    NOT NULL,
        country         VARCHAR(100),
        country_code    VARCHAR(10),
        source_dataset  VARCHAR(50)     NOT NULL DEFAULT 'World Bank IPF',
        created_at      TIMESTAMPTZ     DEFAULT NOW(),
        updated_at      TIMESTAMPTZ     DEFAULT NOW()
    );
    """)

    # contracts
    op.execute("""
    CREATE TABLE IF NOT EXISTS contracts (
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
        supplier_id                         VARCHAR(50)     REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
        contract_amount_usd                 NUMERIC(20, 2)  NOT NULL,
        review_type                         VARCHAR(20),
        calendar_year                       INTEGER,
        borrower_country                    VARCHAR(100)    NOT NULL,
        borrower_country_code               VARCHAR(10)     NOT NULL,
        source_file                         VARCHAR(150)    NOT NULL,
        created_at                          TIMESTAMPTZ     DEFAULT NOW(),
        updated_at                          TIMESTAMPTZ     DEFAULT NOW()
    );
    """)

    # tender_contract_link
    op.execute("""
    CREATE TABLE IF NOT EXISTS tender_contract_link (
        link_id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        tender_id           UUID            NOT NULL REFERENCES tenders(tender_id) ON DELETE RESTRICT,
        contract_id         UUID            NOT NULL REFERENCES contracts(contract_id) ON DELETE RESTRICT,
        confidence_level    VARCHAR(10)     NOT NULL,
        match_method        VARCHAR(50)     NOT NULL,
        matched_reference   VARCHAR(255)    NOT NULL,
        created_at          TIMESTAMPTZ     DEFAULT NOW(),
        CONSTRAINT uq_tender_contract_link UNIQUE (tender_id, contract_id)
    );
    """)

    # invoices
    op.execute("""
    CREATE TABLE IF NOT EXISTS invoices (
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
    """)

    # invoice_items
    op.execute("""
    CREATE TABLE IF NOT EXISTS invoice_items (
        invoice_item_id     UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        invoice_id          UUID            NOT NULL REFERENCES invoices(invoice_id) ON DELETE CASCADE,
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
    """)

    # roles
    op.execute("""
    CREATE TABLE IF NOT EXISTS roles (
        role_id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        role_name       VARCHAR(50)     NOT NULL UNIQUE,
        description     TEXT,
        permissions     JSONB           NOT NULL DEFAULT '[]'::jsonb,
        created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
    );
    """)

    # users
    op.execute("""
    CREATE TABLE IF NOT EXISTS users (
        user_id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        email           VARCHAR(255)    NOT NULL UNIQUE,
        password_hash   VARCHAR(255)    NOT NULL,
        full_name       VARCHAR(255)    NOT NULL,
        role_id         UUID            NOT NULL REFERENCES roles(role_id) ON DELETE RESTRICT,
        department      VARCHAR(255),
        is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
        created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
    );
    """)

    # tender_scores
    op.execute("""
    CREATE TABLE IF NOT EXISTS tender_scores (
        score_id                    UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        tender_id                   UUID            NOT NULL REFERENCES tenders(tender_id) ON DELETE CASCADE,
        risk_score                  NUMERIC(5, 2)   NOT NULL,
        risk_band                   risk_band_enum  NOT NULL,
        model_version               VARCHAR(50)     NOT NULL,
        scored_at                   TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        score_ml_component          NUMERIC(5, 2),
        score_competition_component NUMERIC(5, 2),
        score_timing_component      NUMERIC(5, 2),
        score_forensic_component    NUMERIC(5, 2),
        red_flags                   TEXT,
        audit_explanation           TEXT,
        shap_drivers_raw            JSONB,
        created_at                  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tender_scores_tender_version UNIQUE (tender_id, model_version)
    );
    """)

    # score_drivers
    op.execute("""
    CREATE TABLE IF NOT EXISTS score_drivers (
        driver_id       UUID                    PRIMARY KEY DEFAULT gen_random_uuid(),
        tender_id       UUID                    NOT NULL REFERENCES tenders(tender_id) ON DELETE CASCADE,
        feature         VARCHAR(100)            NOT NULL,
        direction       driver_direction_enum   NOT NULL,
        magnitude       NUMERIC(10, 4)          NOT NULL,
        rank            INTEGER                 NOT NULL CHECK (rank BETWEEN 1 AND 10),
        feature_name    VARCHAR(255),
        created_at      TIMESTAMPTZ             NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_score_drivers_tender_rank UNIQUE (tender_id, rank)
    );
    """)

    # investigations
    op.execute("""
    CREATE TABLE IF NOT EXISTS investigations (
        investigation_id    UUID                        PRIMARY KEY DEFAULT gen_random_uuid(),
        tender_id           UUID                        NOT NULL REFERENCES tenders(tender_id) ON DELETE RESTRICT,
        title               VARCHAR(255)                NOT NULL,
        status              investigation_status_enum   NOT NULL DEFAULT 'Open',
        priority            investigation_priority_enum NOT NULL DEFAULT 'Medium',
        assigned_to         UUID                        REFERENCES users(user_id) ON DELETE SET NULL,
        opened_by           UUID                        REFERENCES users(user_id) ON DELETE SET NULL,
        summary             TEXT,
        finding_summary     TEXT,
        created_at          TIMESTAMPTZ                 NOT NULL DEFAULT NOW(),
        updated_at          TIMESTAMPTZ                 NOT NULL DEFAULT NOW()
    );
    """)

    # investigation_notes
    op.execute("""
    CREATE TABLE IF NOT EXISTS investigation_notes (
        note_id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        investigation_id    UUID            NOT NULL REFERENCES investigations(investigation_id) ON DELETE CASCADE,
        author_id           UUID            REFERENCES users(user_id) ON DELETE SET NULL,
        note_text           TEXT            NOT NULL,
        created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
    );
    """)

    # evidence
    op.execute("""
    CREATE TABLE IF NOT EXISTS evidence (
        evidence_id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        investigation_id    UUID            NOT NULL REFERENCES investigations(investigation_id) ON DELETE CASCADE,
        file_name           VARCHAR(255)    NOT NULL,
        file_path           TEXT            NOT NULL,
        file_size_bytes     BIGINT,
        mime_type           VARCHAR(100),
        description         TEXT,
        uploaded_by         UUID            REFERENCES users(user_id) ON DELETE SET NULL,
        created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
    );
    """)

    # audit_log
    op.execute("""
    CREATE TABLE IF NOT EXISTS audit_log (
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
    """)

    # Trigger to make audit_log strictly append-only
    op.execute("""
    CREATE OR REPLACE FUNCTION trg_prevent_audit_log_modification()
    RETURNS TRIGGER AS $$
    BEGIN
        RAISE EXCEPTION 'audit_log is append-only: % operations are prohibited', TG_OP;
    END;
    $$ LANGUAGE plpgsql;
    """)

    op.execute("""
    DROP TRIGGER IF EXISTS trg_audit_log_immutable ON audit_log;
    CREATE TRIGGER trg_audit_log_immutable
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW
    EXECUTE FUNCTION trg_prevent_audit_log_modification();
    """)

    # 4. Indexes
    # buyers
    op.execute("CREATE INDEX IF NOT EXISTS idx_buyers_name ON buyers (buyer_name);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_buyers_name_trgm ON buyers USING gin (buyer_name gin_trgm_ops);")

    # suppliers
    op.execute("CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers (supplier_name);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_suppliers_name_trgm ON suppliers USING gin (supplier_name gin_trgm_ops);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_suppliers_country ON suppliers (country_code);")

    # tenders filters
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_buyer_id ON tenders (buyer_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_ocid ON tenders (ocid);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_source_id ON tenders (source_tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_stage ON tenders (stage);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_category ON tenders (category);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_proc_method ON tenders (procurement_method);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_fiscal_year ON tenders (fiscal_year);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_date_published ON tenders (date_published);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_bid_opening_date ON tenders (bid_opening_date);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_ext_ref ON tenders (external_reference);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tenders_num_tenderers ON tenders (number_of_tenderers);")

    # tenders Full-Text Search
    op.execute("""
    CREATE INDEX IF NOT EXISTS idx_tenders_fts
    ON tenders USING gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')));
    """)

    # items & milestones
    op.execute("CREATE INDEX IF NOT EXISTS idx_items_tender_id ON items (tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_milestones_tender_id ON tender_milestones (tender_id);")

    # contracts & linkages
    op.execute("CREATE INDEX IF NOT EXISTS idx_contracts_wb_number ON contracts (wb_contract_number);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_contracts_supplier_id ON contracts (supplier_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_contracts_borrower_ref ON contracts (borrower_contract_reference_number);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_contracts_project_id ON contracts (project_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tcl_tender_id ON tender_contract_link (tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tcl_contract_id ON tender_contract_link (contract_id);")

    # invoices
    op.execute("CREATE INDEX IF NOT EXISTS idx_invoices_contract_id ON invoices (contract_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_invoices_supplier_id ON invoices (supplier_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_invoices_tender_id ON invoices (tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_inv_items_invoice_id ON invoice_items (invoice_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_inv_items_item_id ON invoice_items (item_id);")

    # tender_scores filters
    op.execute("CREATE INDEX IF NOT EXISTS idx_tender_scores_tender_id ON tender_scores (tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tender_scores_risk_score ON tender_scores (risk_score);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tender_scores_risk_band ON tender_scores (risk_band);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tender_scores_scored_at ON tender_scores (scored_at);")

    # score_drivers
    op.execute("CREATE INDEX IF NOT EXISTS idx_score_drivers_tender_id ON score_drivers (tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_score_drivers_rank ON score_drivers (rank);")

    # investigations & workflow
    op.execute("CREATE INDEX IF NOT EXISTS idx_investigations_tender_id ON investigations (tender_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_investigations_status ON investigations (status);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_investigations_priority ON investigations (priority);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_investigations_assigned_to ON investigations (assigned_to);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_inv_notes_investigation_id ON investigation_notes (investigation_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_evidence_investigation_id ON evidence (investigation_id);")

    # audit_log
    op.execute("CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log (user_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log (entity_type, entity_id);")
    op.execute("CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log (created_at);")


def downgrade() -> None:
    # Drop trigger and function
    op.execute("DROP TRIGGER IF EXISTS trg_audit_log_immutable ON audit_log;")
    op.execute("DROP FUNCTION IF EXISTS trg_prevent_audit_log_modification();")

    # Drop tables in reverse order
    tables = [
        "audit_log", "evidence", "investigation_notes", "investigations",
        "score_drivers", "tender_scores", "users", "roles",
        "invoice_items", "invoices", "tender_contract_link", "contracts",
        "suppliers", "tender_milestones", "items", "tenders", "buyers"
    ]
    for table in tables:
        op.execute(f"DROP TABLE IF EXISTS {table} CASCADE;")

    # Drop enums
    enums = [
        "investigation_priority_enum", "investigation_status_enum",
        "driver_direction_enum", "risk_band_enum", "invoice_status_enum",
        "milestone_type_enum", "milestone_code_enum", "payment_mode_enum",
        "tender_stage_enum", "contract_type_enum", "procurement_category_enum",
        "procurement_method_enum"
    ]
    for enum in enums:
        op.execute(f"DROP TYPE IF EXISTS {enum} CASCADE;")
