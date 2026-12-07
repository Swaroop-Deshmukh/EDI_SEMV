"""Add auditor_labels table with append-only enforcement for Phase 10 feedback loop

Revision ID: 0004_auditor_labels
Revises: 0003_vendors_awards_bids
Create Date: 2026-10-22 11:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0004_auditor_labels"
down_revision: Union[str, None] = "0003_vendors_awards_bids"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. auditor_labels table
    op.create_table(
        "auditor_labels",
        sa.Column(
            "label_id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "tender_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tenders.tender_id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "disposition",
            sa.String(length=50),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.user_id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
        sa.Column("user_email", sa.String(length=255), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("metadata", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("NOW()"),
            nullable=False,
            index=True,
        ),
    )

    # Add CHECK constraint on disposition values
    op.create_check_constraint(
        "ck_auditor_labels_disposition",
        "auditor_labels",
        "disposition IN ('Confirmed Issue', 'False Positive', 'Needs Info')",
    )

    # 2. Append-only trigger enforcement
    op.execute("""
    CREATE OR REPLACE FUNCTION trg_prevent_auditor_labels_modification()
    RETURNS TRIGGER AS $$
    BEGIN
        RAISE EXCEPTION 'auditor_labels is append-only: % operations are prohibited', TG_OP;
    END;
    $$ LANGUAGE plpgsql;
    """)

    op.execute("""
    DROP TRIGGER IF EXISTS trg_auditor_labels_immutable ON auditor_labels;
    CREATE TRIGGER trg_auditor_labels_immutable
    BEFORE UPDATE OR DELETE ON auditor_labels
    FOR EACH ROW
    EXECUTE FUNCTION trg_prevent_auditor_labels_modification();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_auditor_labels_immutable ON auditor_labels;")
    op.execute("DROP FUNCTION IF EXISTS trg_prevent_auditor_labels_modification();")
    op.drop_table("auditor_labels")
