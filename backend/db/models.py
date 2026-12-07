"""SQLAlchemy 2.x declarative models matching the PostgreSQL database schema."""

import uuid

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from backend.db.session import Base


class Buyer(Base):
    __tablename__ = "buyers"

    buyer_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    buyer_name = Column(Text, nullable=False, unique=True, index=True)
    department_code = Column(Text, nullable=True)
    country = Column(Text, default="India")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    tenders = relationship("Tender", back_populates="buyer", cascade="all, delete-orphan")


class Tender(Base):
    __tablename__ = "tenders"

    tender_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ocid = Column(Text, nullable=False, unique=True, index=True)
    ocds_release_id = Column(Text, nullable=False, unique=True)
    source_tender_id = Column(Text, nullable=False, unique=True, index=True)
    buyer_id = Column(UUID(as_uuid=True), ForeignKey("buyers.buyer_id"), nullable=False, index=True)

    title = Column(Text, nullable=True)
    description = Column(Text, nullable=True)
    stage = Column(String(50), nullable=True, default="Unknown", index=True)
    procurement_method = Column(String(50), nullable=True, default="Unknown", index=True)
    category = Column(String(50), nullable=True, index=True)
    contract_type = Column(String(50), nullable=True, default="Other")
    fiscal_year = Column(String(20), nullable=True, index=True)
    payment_mode = Column(String(50), nullable=True)
    external_reference = Column(Text, nullable=True, index=True)

    estimated_value = Column(Numeric(20, 2), nullable=True)
    number_of_tenderers = Column(Integer, nullable=True)
    duration_days = Column(Integer, nullable=True)

    allow_two_stage = Column(Boolean, default=False)
    allow_preferential = Column(Boolean, default=False)
    multi_currency = Column(Boolean, default=False)

    date_published = Column(DateTime(timezone=True), nullable=True, index=True)
    bid_opening_date = Column(DateTime(timezone=True), nullable=True, index=True)
    submission_method = Column(Text, nullable=True)
    source_file = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    buyer = relationship("Buyer", back_populates="tenders")
    items = relationship("Item", back_populates="tender", cascade="all, delete-orphan")
    milestones = relationship("TenderMilestone", back_populates="tender", cascade="all, delete-orphan")
    score = relationship("TenderScore", back_populates="tender", uselist=False, cascade="all, delete-orphan")
    drivers = relationship("ScoreDriver", back_populates="tender", cascade="all, delete-orphan")
    investigations = relationship("Investigation", back_populates="tender")
    awards = relationship("Award", back_populates="tender")
    bids = relationship("Bid", back_populates="tender")
    labels = relationship("AuditorLabel", back_populates="tender", cascade="all, delete-orphan")


class Item(Base):
    __tablename__ = "items"

    item_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=False, index=True)
    description = Column(Text, nullable=False)
    category = Column(Text, nullable=True)
    unit_price = Column(Numeric(20, 2), nullable=True)
    quantity = Column(Numeric(15, 4), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tender = relationship("Tender", back_populates="items")


class TenderMilestone(Base):
    __tablename__ = "tender_milestones"

    milestone_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=False, index=True)
    code = Column(String(50), nullable=True)
    type = Column(String(50), nullable=True)
    title = Column(Text, nullable=True)
    due_date = Column(Date, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tender = relationship("Tender", back_populates="milestones")


class TenderScore(Base):
    __tablename__ = "tender_scores"

    score_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=False, unique=True, index=True)
    risk_score = Column(Numeric(5, 2), nullable=False, index=True)
    risk_band = Column(String(20), nullable=False, index=True)
    model_version = Column(String(50), nullable=False)
    scored_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)

    score_ml_component = Column(Numeric(5, 2), nullable=True)
    score_competition_component = Column(Numeric(5, 2), nullable=True)
    score_timing_component = Column(Numeric(5, 2), nullable=True)
    score_forensic_component = Column(Numeric(5, 2), nullable=True)

    red_flags = Column(Text, nullable=True)
    audit_explanation = Column(Text, nullable=True)
    shap_drivers_raw = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tender = relationship("Tender", back_populates="score")


class ScoreDriver(Base):
    __tablename__ = "score_drivers"

    driver_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=False, index=True)
    feature = Column(String(100), nullable=False)
    direction = Column(String(50), nullable=False)
    magnitude = Column(Numeric(10, 4), nullable=False)
    rank = Column(Integer, nullable=False, index=True)
    feature_name = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tender = relationship("Tender", back_populates="drivers")


class Role(Base):
    __tablename__ = "roles"

    role_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    role_name = Column(String(50), nullable=False, unique=True)
    description = Column(Text, nullable=True)
    permissions = Column(JSONB, default=list)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    __tablename__ = "users"

    user_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    role_id = Column(UUID(as_uuid=True), ForeignKey("roles.role_id"), nullable=False)
    department = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Investigation(Base):
    __tablename__ = "investigations"

    investigation_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    status = Column(String(50), nullable=False, default="Open", index=True)
    priority = Column(String(20), nullable=False, default="Medium", index=True)
    assigned_to = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=True, index=True)
    opened_by = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=True)
    summary = Column(Text, nullable=True)
    finding_summary = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    tender = relationship("Tender", back_populates="investigations")
    notes = relationship(
        "InvestigationNote",
        back_populates="investigation",
        cascade="all, delete-orphan",
        order_by="InvestigationNote.created_at.desc()",
    )
    evidence = relationship(
        "Evidence", back_populates="investigation", cascade="all, delete-orphan", order_by="Evidence.created_at.desc()"
    )


class InvestigationNote(Base):
    __tablename__ = "investigation_notes"

    note_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    investigation_id = Column(
        UUID(as_uuid=True), ForeignKey("investigations.investigation_id"), nullable=False, index=True
    )
    author_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=True)
    note_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    investigation = relationship("Investigation", back_populates="notes")


class Evidence(Base):
    __tablename__ = "evidence"

    evidence_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    investigation_id = Column(
        UUID(as_uuid=True), ForeignKey("investigations.investigation_id"), nullable=False, index=True
    )
    file_name = Column(String(255), nullable=False)
    file_path = Column(Text, nullable=False)
    file_size_bytes = Column(Numeric(15, 0), nullable=True)
    mime_type = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)
    uploaded_by = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    investigation = relationship("Investigation", back_populates="evidence")


class AuditLog(Base):
    __tablename__ = "audit_log"

    log_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id"), nullable=True, index=True)
    action = Column(String(100), nullable=False)
    entity_type = Column(String(100), nullable=False, index=True)
    entity_id = Column(String(255), nullable=False, index=True)
    changes = Column(JSONB, nullable=True)
    ip_address = Column(INET, nullable=True)
    user_agent = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)


class PipelineRun(Base):
    __tablename__ = "pipeline_runs"

    run_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    trigger_type = Column(String(50), default="scheduled", nullable=False)  # scheduled, manual, one_shot
    status = Column(String(50), default="running", nullable=False, index=True)  # running, success, failed
    started_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    duration_seconds = Column(Float, nullable=True)
    records_ingested = Column(Integer, default=0)
    records_scored = Column(Integer, default=0)
    anomalies_detected = Column(Integer, default=0)
    error_message = Column(Text, nullable=True)


class Vendor(Base):
    __tablename__ = "vendors"

    vendor_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    raw_name = Column(Text, nullable=False)
    normalized_name = Column(Text, nullable=False, index=True)
    match_confidence = Column(Float, default=1.0, nullable=False)
    tax_id = Column(String(50), nullable=True, index=True)
    address = Column(Text, nullable=True)
    city = Column(String(100), nullable=True)
    country = Column(String(100), default="India")
    country_code = Column(String(10), nullable=True)
    external_supplier_id = Column(String(100), nullable=True, index=True)
    source = Column(String(50), nullable=False, default="world_bank", index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    awards = relationship("Award", back_populates="vendor")
    bids = relationship("Bid", back_populates="vendor")


class Award(Base):
    __tablename__ = "awards"

    award_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=True, index=True)
    vendor_id = Column(UUID(as_uuid=True), ForeignKey("vendors.vendor_id"), nullable=False, index=True)
    award_reference = Column(String(255), nullable=True, index=True)
    contract_description = Column(Text, nullable=True)
    award_date = Column(Date, nullable=True, index=True)
    award_amount = Column(Numeric(20, 2), nullable=False)
    currency = Column(String(10), default="USD", nullable=False)
    award_amount_inr = Column(Numeric(20, 2), nullable=True)
    match_type = Column(String(50), nullable=True, index=True)
    match_score = Column(Float, nullable=True)
    source = Column(String(50), nullable=False, default="world_bank", index=True)
    raw_data = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tender = relationship("Tender", back_populates="awards")
    vendor = relationship("Vendor", back_populates="awards")


class Bid(Base):
    __tablename__ = "bids"

    bid_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(UUID(as_uuid=True), ForeignKey("tenders.tender_id"), nullable=True, index=True)
    vendor_id = Column(UUID(as_uuid=True), ForeignKey("vendors.vendor_id"), nullable=False, index=True)
    bid_amount = Column(Numeric(20, 2), nullable=True)
    bid_rank = Column(Integer, nullable=True)
    is_winning_bid = Column(Boolean, default=False, nullable=False)
    technical_score = Column(Float, nullable=True)
    source = Column(String(50), nullable=False, default="assam_state", index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tender = relationship("Tender", back_populates="bids")
    vendor = relationship("Vendor", back_populates="bids")


class AuditorLabel(Base):
    """Auditor disposition and ground truth label stored in an append-only audit table."""

    __tablename__ = "auditor_labels"

    label_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tender_id = Column(
        UUID(as_uuid=True), ForeignKey("tenders.tender_id", ondelete="CASCADE"), nullable=False, index=True
    )
    disposition = Column(String(50), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True, index=True)
    user_email = Column(String(255), nullable=False)
    reason = Column(Text, nullable=False)
    notes = Column(Text, nullable=True)
    label_metadata = Column("metadata", JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)

    tender = relationship("Tender", back_populates="labels")
    user = relationship("User")
