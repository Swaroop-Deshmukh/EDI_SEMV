"""Add vendors, awards, and bids tables for Phase 9 award and network features

Revision ID: 0003_vendors_awards_bids
Revises: 0002_pipeline_runs
Create Date: 2026-10-21 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0003_vendors_awards_bids'
down_revision: Union[str, None] = '0002_pipeline_runs'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. vendors table
    op.create_table(
        'vendors',
        sa.Column('vendor_id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('raw_name', sa.Text(), nullable=False),
        sa.Column('normalized_name', sa.Text(), nullable=False),
        sa.Column('match_confidence', sa.Float(), server_default='1.0', nullable=False),
        sa.Column('tax_id', sa.String(length=50), nullable=True),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('city', sa.String(length=100), nullable=True),
        sa.Column('country', sa.String(length=100), server_default='India', nullable=True),
        sa.Column('country_code', sa.String(length=10), nullable=True),
        sa.Column('external_supplier_id', sa.String(length=100), nullable=True),
        sa.Column('source', sa.String(length=50), server_default='world_bank', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    )
    op.create_index('idx_vendors_normalized_name', 'vendors', ['normalized_name'], unique=False)
    op.create_index('idx_vendors_external_supplier_id', 'vendors', ['external_supplier_id'], unique=False)
    op.create_index('idx_vendors_source', 'vendors', ['source'], unique=False)
    op.create_index('idx_vendors_tax_id', 'vendors', ['tax_id'], unique=False)

    # 2. awards table
    op.create_table(
        'awards',
        sa.Column('award_id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tender_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenders.tender_id', ondelete='SET NULL'), nullable=True),
        sa.Column('vendor_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('vendors.vendor_id', ondelete='CASCADE'), nullable=False),
        sa.Column('award_reference', sa.String(length=255), nullable=True),
        sa.Column('contract_description', sa.Text(), nullable=True),
        sa.Column('award_date', sa.Date(), nullable=True),
        sa.Column('award_amount', sa.Numeric(precision=20, scale=2), nullable=False),
        sa.Column('currency', sa.String(length=10), server_default='USD', nullable=False),
        sa.Column('award_amount_inr', sa.Numeric(precision=20, scale=2), nullable=True),
        sa.Column('match_type', sa.String(length=50), nullable=True),
        sa.Column('match_score', sa.Float(), nullable=True),
        sa.Column('source', sa.String(length=50), server_default='world_bank', nullable=False),
        sa.Column('raw_data', postgresql.JSONB(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    )
    op.create_index('idx_awards_tender_id', 'awards', ['tender_id'], unique=False)
    op.create_index('idx_awards_vendor_id', 'awards', ['vendor_id'], unique=False)
    op.create_index('idx_awards_award_reference', 'awards', ['award_reference'], unique=False)
    op.create_index('idx_awards_award_date', 'awards', ['award_date'], unique=False)
    op.create_index('idx_awards_source', 'awards', ['source'], unique=False)

    # 3. bids table (ready for Option C / State award results)
    op.create_table(
        'bids',
        sa.Column('bid_id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tender_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenders.tender_id', ondelete='CASCADE'), nullable=True),
        sa.Column('vendor_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('vendors.vendor_id', ondelete='CASCADE'), nullable=False),
        sa.Column('bid_amount', sa.Numeric(precision=20, scale=2), nullable=True),
        sa.Column('bid_rank', sa.Integer(), nullable=True),
        sa.Column('is_winning_bid', sa.Boolean(), server_default='false', nullable=False),
        sa.Column('technical_score', sa.Float(), nullable=True),
        sa.Column('source', sa.String(length=50), server_default='assam_state', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    )
    op.create_index('idx_bids_tender_id', 'bids', ['tender_id'], unique=False)
    op.create_index('idx_bids_vendor_id', 'bids', ['vendor_id'], unique=False)
    op.create_index('idx_bids_source', 'bids', ['source'], unique=False)


def downgrade() -> None:
    op.drop_table('bids')
    op.drop_table('awards')
    op.drop_table('vendors')
