"""Add pipeline_runs table for tracking scheduled and one-shot ingestion/scoring runs

Revision ID: 0002_pipeline_runs
Revises: 0001_initial_schema
Create Date: 2026-10-21 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0002_pipeline_runs'
down_revision: Union[str, None] = '0001_initial_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'pipeline_runs',
        sa.Column('run_id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('trigger_type', sa.String(length=50), nullable=False, server_default='scheduled'),
        sa.Column('status', sa.String(length=50), nullable=False, server_default='running'),
        sa.Column('started_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('duration_seconds', sa.Float(), nullable=True),
        sa.Column('records_ingested', sa.Integer(), server_default='0', nullable=False),
        sa.Column('records_scored', sa.Integer(), server_default='0', nullable=False),
        sa.Column('anomalies_detected', sa.Integer(), server_default='0', nullable=False),
        sa.Column('error_message', sa.Text(), nullable=True),
    )
    op.create_index('idx_pipeline_runs_started_at', 'pipeline_runs', ['started_at'], unique=False)
    op.create_index('idx_pipeline_runs_status', 'pipeline_runs', ['status'], unique=False)


def downgrade() -> None:
    op.drop_index('idx_pipeline_runs_status', table_name='pipeline_runs')
    op.drop_index('idx_pipeline_runs_started_at', table_name='pipeline_runs')
    op.drop_table('pipeline_runs')
