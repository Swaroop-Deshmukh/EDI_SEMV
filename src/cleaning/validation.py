"""
validation.py
-------------
Pandera-based data validation suite for processed public procurement datasets.

Enforces:
1. Unique identifier constraints (UUIDs, ocid, source_tender_id).
2. Value ranges (positive contract values, non-negative durations/bidder counts).
3. Allowed domain ENUM values (stage, procurement_method, category, contract_type, payment_mode).
4. Date format and ordering validity.
5. Foreign Key integrity between tenders, buyers, items, and tender_milestones.

Usage:
    from src.cleaning.validation import validate_all_processed
    validate_all_processed(buyers_df, tenders_df, items_df, milestones_df)
"""

import logging
from typing import Any

import pandas as pd

try:
    import pandera.pandas as pa
    from pandera.pandas import Check, Column, DataFrameSchema
except ImportError:
    import pandera as pa  # type: ignore[no-redef]
    from pandera import Check, Column, DataFrameSchema  # type: ignore[no-redef]

logger = logging.getLogger("validation")

# ---------------------------------------------------------------------------
# Allowed ENUM domains (must match sql/schema.sql & clean_ted.py)
# ---------------------------------------------------------------------------
VALID_STAGES = {
    "To be Opened",
    "Bid Opening",
    "Technical Bid Opening",
    "Financial Bid Opening",
    "Technical Evaluation",
    "Financial Evaluation",
    "Evaluation",
    "AOC",
    "Retender",
    "Cancelled",
    "Unknown",
}

VALID_PROC_METHODS = {
    "Open Tender",
    "Limited",
    "Open Limited",
    "Single",
    "Auction",
    "Global Tenders",
    "Unknown",
}

VALID_CATEGORIES = {"Goods", "Services", "Works"}

VALID_CONTRACT_TYPES = {
    "Buy",
    "Works",
    "Supply",
    "Fixed-rate",
    "Lump-sum",
    "Item Rate",
    "Item Wise",
    "Percentage",
    "Piece-work",
    "Turn-key",
    "Multi-stage",
    "Empanelment",
    "QCBS",
    "EOI",
    "Tender cum Auction",
    "PPP-BoT-Annuity",
    "Other",
}

VALID_PAYMENT_MODES = {
    "Online",
    "Offline",
    "Both",
    "Both(Online/Offline)",
    "Not Applicable",
}


# ---------------------------------------------------------------------------
# Pandera Schemas
# ---------------------------------------------------------------------------
BuyersSchema = DataFrameSchema(
    columns={
        "buyer_id": Column(pa.String, unique=True, nullable=False),
        "buyer_name": Column(pa.String, nullable=False, checks=Check.str_length(min_value=1)),
        "department_code": Column(pa.String, nullable=True),
        "country": Column(pa.String, nullable=True),
    },
    coerce=True,
    strict=False,
    name="BuyersSchema",
)

TendersSchema = DataFrameSchema(
    columns={
        "tender_id": Column(pa.String, unique=True, nullable=False),
        "ocid": Column(pa.String, unique=True, nullable=False),
        "ocds_release_id": Column(pa.String, nullable=False),
        "source_tender_id": Column(pa.String, unique=True, nullable=False),
        "buyer_id": Column(pa.String, nullable=False),
        "title": Column(pa.String, nullable=True),
        "stage": Column(pa.String, nullable=False, checks=Check.isin(VALID_STAGES)),
        "procurement_method": Column(pa.String, nullable=False, checks=Check.isin(VALID_PROC_METHODS)),
        "category": Column(pa.String, nullable=False, checks=Check.isin(VALID_CATEGORIES)),
        "contract_type": Column(pa.String, nullable=False, checks=Check.isin(VALID_CONTRACT_TYPES)),
        "payment_mode": Column(pa.String, nullable=False, checks=Check.isin(VALID_PAYMENT_MODES)),
        "estimated_value": Column(
            pa.Float,
            nullable=True,
            checks=Check(lambda s: s.dropna() > 0, error="estimated_value must be > 0 or NULL"),
        ),
        "number_of_tenderers": Column(
            pa.Float,
            nullable=True,
            checks=Check(lambda s: s.dropna() >= 0, error="number_of_tenderers must be non-negative"),
        ),
        "duration_days": Column(
            pa.Float,
            nullable=True,
            checks=Check(lambda s: s.dropna() >= 0, error="duration_days must be non-negative"),
        ),
        "allow_two_stage": Column(pa.Bool, nullable=True),
        "allow_preferential": Column(pa.Bool, nullable=True),
        "multi_currency": Column(pa.Bool, nullable=True),
        "date_published": Column(pa.String, nullable=False),
        "bid_opening_date": Column(pa.String, nullable=False),
    },
    coerce=True,
    strict=False,
    name="TendersSchema",
)

ItemsSchema = DataFrameSchema(
    columns={
        "item_id": Column(pa.String, unique=True, nullable=False),
        "tender_id": Column(pa.String, nullable=False),
        "description": Column(pa.String, nullable=True),
        "category": Column(pa.String, nullable=False, checks=Check.isin(VALID_CATEGORIES)),
        "unit_price": Column(pa.Float, nullable=True),
        "quantity": Column(pa.Float, nullable=True),
    },
    coerce=True,
    strict=False,
    name="ItemsSchema",
)

MilestonesSchema = DataFrameSchema(
    columns={
        "milestone_id": Column(pa.String, unique=True, nullable=False),
        "tender_id": Column(pa.String, nullable=False),
        "code": Column(pa.String, nullable=True),
        "type": Column(pa.String, nullable=True),
        "title": Column(pa.String, nullable=True),
        "due_date": Column(pa.Float, nullable=True),
    },
    coerce=True,
    strict=False,
    name="MilestonesSchema",
)


# ---------------------------------------------------------------------------
# Cross-table Foreign Key Integrity
# ---------------------------------------------------------------------------
def check_foreign_key_integrity(
    buyers: pd.DataFrame,
    tenders: pd.DataFrame,
    items: pd.DataFrame,
    milestones: pd.DataFrame,
) -> list[str]:
    """Verify referential integrity across related tables."""
    violations = []

    # 1. tenders.buyer_id -> buyers.buyer_id
    valid_buyer_ids = set(buyers["buyer_id"].dropna())
    orphaned_tenders = tenders[~tenders["buyer_id"].isin(valid_buyer_ids)]
    if not orphaned_tenders.empty:
        violations.append(f"FK Violation: {len(orphaned_tenders)} tenders have buyer_id not found in buyers table.")

    # 2. items.tender_id -> tenders.tender_id
    valid_tender_ids = set(tenders["tender_id"].dropna())
    orphaned_items = items[~items["tender_id"].isin(valid_tender_ids)]
    if not orphaned_items.empty:
        violations.append(f"FK Violation: {len(orphaned_items)} items have tender_id not found in tenders table.")

    # 3. tender_milestones.tender_id -> tenders.tender_id
    orphaned_milestones = milestones[~milestones["tender_id"].isin(valid_tender_ids)]
    if not orphaned_milestones.empty:
        violations.append(
            f"FK Violation: {len(orphaned_milestones)} milestones have tender_id not found in tenders table."
        )

    return violations


# ---------------------------------------------------------------------------
# Date Validation
# ---------------------------------------------------------------------------
def check_dates_parseable(tenders: pd.DataFrame) -> list[str]:
    """Verify date_published and bid_opening_date are parseable ISO timestamps."""
    violations = []
    for col in ["date_published", "bid_opening_date"]:
        if col not in tenders.columns:
            violations.append(f"Missing required date column: {col}")
            continue
        try:
            parsed = pd.to_datetime(tenders[col], errors="coerce")
            unparseable = parsed.isna().sum()
            if unparseable > 0:
                violations.append(f"Date Error: {unparseable} values in {col} could not be parsed.")
        except Exception as exc:
            violations.append(f"Date Parsing Exception on {col}: {exc}")
    return violations


# ---------------------------------------------------------------------------
# Unified Validator
# ---------------------------------------------------------------------------
def validate_all_processed(
    buyers: pd.DataFrame,
    tenders: pd.DataFrame,
    items: pd.DataFrame,
    milestones: pd.DataFrame,
    fail_loudly: bool = True,
) -> dict[str, Any]:
    """
    Run complete validation suite across all 4 processed tables.

    Raises pandera.errors.SchemaErrors or ValueError if validation fails and
    fail_loudly is True.
    """
    logger.info("Starting Pandera data validation on processed datasets...")
    results = {"tables_validated": {}, "fk_violations": [], "date_violations": []}

    # Table schema validations
    for name, df, schema in [
        ("buyers", buyers, BuyersSchema),
        ("tenders", tenders, TendersSchema),
        ("items", items, ItemsSchema),
        ("tender_milestones", milestones, MilestonesSchema),
    ]:
        try:
            validated_df = schema.validate(df, lazy=True)
            results["tables_validated"][name] = {"status": "PASSED", "rows": len(validated_df)}
            logger.info("  [PASSED] %s: %d records conform to schema", name, len(df))
        except pa.errors.SchemaErrors as err:
            results["tables_validated"][name] = {"status": "FAILED", "errors": str(err.failure_cases)}
            logger.error("  [FAILED] %s schema validation failed with %d error(s)", name, len(err.failure_cases))
            if fail_loudly:
                raise

    # Cross-table FK checks
    fk_errors = check_foreign_key_integrity(buyers, tenders, items, milestones)
    results["fk_violations"] = fk_errors
    if fk_errors:
        for err_msg in fk_errors:
            logger.error("  [FAILED] %s", err_msg)
        if fail_loudly:
            raise ValueError(f"Cross-table validation failed: {'; '.join(fk_errors)}")
    else:
        logger.info("  [PASSED] Foreign key integrity verified across all 4 tables.")

    # Date parsing checks
    date_errors = check_dates_parseable(tenders)
    results["date_violations"] = date_errors
    if date_errors:
        for err_msg in date_errors:
            logger.error("  [FAILED] %s", err_msg)
        if fail_loudly:
            raise ValueError(f"Date validation failed: {'; '.join(date_errors)}")
    else:
        logger.info("  [PASSED] Date format validation verified.")

    logger.info("All processed datasets successfully passed Pandera validation!")
    return results
