"""
test_validation.py
------------------
Unit tests for Pandera-based data validation and referential integrity checks.
Verifies that validation passes on valid datasets and fails loudly on deliberately
corrupted sample data (duplicate keys, foreign key orphans, out-of-range values, invalid enums).
"""

import uuid

import pandas as pd
import pandera.pandas as pa
import pytest

from src.cleaning.validation import (
    BuyersSchema,
    ItemsSchema,
    MilestonesSchema,
    TendersSchema,
    check_dates_parseable,
    check_foreign_key_integrity,
    validate_all_processed,
)


@pytest.fixture
def valid_sample_datasets():
    """Create a minimal valid set of relational procurement tables."""
    buyer_id_1 = str(uuid.uuid4())
    buyer_id_2 = str(uuid.uuid4())
    tender_id_1 = str(uuid.uuid4())
    tender_id_2 = str(uuid.uuid4())
    item_id_1 = str(uuid.uuid4())
    item_id_2 = str(uuid.uuid4())
    milestone_id_1 = str(uuid.uuid4())

    buyers_df = pd.DataFrame(
        [
            {
                "buyer_id": buyer_id_1,
                "buyer_name": "Public Works Department",
                "department_code": "PWD",
                "country": "India",
            },
            {
                "buyer_id": buyer_id_2,
                "buyer_name": "Water Resources Department",
                "department_code": "WRD",
                "country": "India",
            },
        ]
    )

    tenders_df = pd.DataFrame(
        [
            {
                "tender_id": tender_id_1,
                "ocid": "ocds-kjhdrl-2021_PWD_1_1",
                "ocds_release_id": "ocds-kjhdrl-2021_PWD_1_1-2022-09-29",
                "source_tender_id": "2021_PWD_1_1",
                "buyer_id": buyer_id_1,
                "title": "Road Construction Package A",
                "stage": "AOC",
                "procurement_method": "Open Tender",
                "category": "Works",
                "contract_type": "Item Rate",
                "payment_mode": "Online",
                "estimated_value": 4500000.0,
                "number_of_tenderers": 4.0,
                "duration_days": 90.0,
                "allow_two_stage": False,
                "allow_preferential": False,
                "multi_currency": False,
                "date_published": "2021-04-10T10:00:00",
                "bid_opening_date": "2021-05-15T14:00:00",
            },
            {
                "tender_id": tender_id_2,
                "ocid": "ocds-kjhdrl-2021_WRD_2_1",
                "ocds_release_id": "ocds-kjhdrl-2021_WRD_2_1-2022-09-29",
                "source_tender_id": "2021_WRD_2_1",
                "buyer_id": buyer_id_2,
                "title": "Embankment Repair Work",
                "stage": "Technical Evaluation",
                "procurement_method": "Open Tender",
                "category": "Works",
                "contract_type": "Percentage",
                "payment_mode": "Offline",
                "estimated_value": None,
                "number_of_tenderers": 2.0,
                "duration_days": 45.0,
                "allow_two_stage": False,
                "allow_preferential": False,
                "multi_currency": False,
                "date_published": "2021-06-01T09:00:00",
                "bid_opening_date": "2021-06-30T15:00:00",
            },
        ]
    )

    items_df = pd.DataFrame(
        [
            {
                "item_id": item_id_1,
                "tender_id": tender_id_1,
                "description": "Bituminous Macadam surfacing",
                "category": "Works",
                "unit_price": None,
                "quantity": None,
            },
            {
                "item_id": item_id_2,
                "tender_id": tender_id_2,
                "description": "Earthwork excavation for embankment",
                "category": "Works",
                "unit_price": None,
                "quantity": None,
            },
        ]
    )

    milestones_df = pd.DataFrame(
        [
            {
                "milestone_id": milestone_id_1,
                "tender_id": tender_id_1,
                "code": "Bid Opening Date",
                "type": "assessment",
                "title": "Technical Bid Opening",
                "due_date": None,
            },
        ]
    )

    return buyers_df, tenders_df, items_df, milestones_df


def test_validation_passes_on_valid_sample(valid_sample_datasets):
    """Test that well-formed datasets pass all schema and integrity validations."""
    buyers, tenders, items, milestones = valid_sample_datasets
    results = validate_all_processed(buyers, tenders, items, milestones, fail_loudly=True)
    assert results["tables_validated"]["buyers"]["status"] == "PASSED"
    assert results["tables_validated"]["tenders"]["status"] == "PASSED"
    assert results["tables_validated"]["items"]["status"] == "PASSED"
    assert results["tables_validated"]["tender_milestones"]["status"] == "PASSED"
    assert len(results["fk_violations"]) == 0
    assert len(results["date_violations"]) == 0


def test_validation_fails_on_duplicate_tender_id(valid_sample_datasets):
    """Test that duplicate tender_id triggers Pandera SchemaErrors."""
    buyers, tenders, items, milestones = valid_sample_datasets
    # Introduce duplicate tender_id
    tenders_corrupted = tenders.copy()
    tenders_corrupted.loc[1, "tender_id"] = tenders_corrupted.loc[0, "tender_id"]

    with pytest.raises(pa.errors.SchemaErrors):
        validate_all_processed(buyers, tenders_corrupted, items, milestones, fail_loudly=True)


def test_validation_fails_on_broken_foreign_key_tender_buyer(valid_sample_datasets):
    """Test that an orphaned tender with invalid buyer_id triggers FK integrity failure."""
    buyers, tenders, items, milestones = valid_sample_datasets
    tenders_corrupted = tenders.copy()
    tenders_corrupted.loc[0, "buyer_id"] = "non-existent-buyer-uuid"

    with pytest.raises(ValueError, match="FK Violation"):
        validate_all_processed(buyers, tenders_corrupted, items, milestones, fail_loudly=True)


def test_validation_fails_on_broken_foreign_key_item_tender(valid_sample_datasets):
    """Test that an orphaned item with non-existent tender_id triggers FK integrity failure."""
    buyers, tenders, items, milestones = valid_sample_datasets
    items_corrupted = items.copy()
    items_corrupted.loc[0, "tender_id"] = "non-existent-tender-uuid"

    with pytest.raises(ValueError, match="FK Violation"):
        validate_all_processed(buyers, tenders, items_corrupted, milestones, fail_loudly=True)


def test_validation_fails_on_negative_contract_value(valid_sample_datasets):
    """Test that a negative estimated_value triggers Pandera validation error."""
    buyers, tenders, items, milestones = valid_sample_datasets
    tenders_corrupted = tenders.copy()
    tenders_corrupted.loc[0, "estimated_value"] = -500000.0

    with pytest.raises(pa.errors.SchemaErrors):
        validate_all_processed(buyers, tenders_corrupted, items, milestones, fail_loudly=True)


def test_validation_fails_on_invalid_enum_stage(valid_sample_datasets):
    """Test that an out-of-vocabulary stage name triggers Pandera validation error."""
    buyers, tenders, items, milestones = valid_sample_datasets
    tenders_corrupted = tenders.copy()
    tenders_corrupted.loc[0, "stage"] = "INVALID_CORRUPT_STAGE"

    with pytest.raises(pa.errors.SchemaErrors):
        validate_all_processed(buyers, tenders_corrupted, items, milestones, fail_loudly=True)


def test_validation_fails_on_unparseable_date(valid_sample_datasets):
    """Test that an invalid date string triggers date validation failure."""
    buyers, tenders, items, milestones = valid_sample_datasets
    tenders_corrupted = tenders.copy()
    tenders_corrupted.loc[0, "date_published"] = "INVALID_NOT_A_DATE"

    with pytest.raises(ValueError, match="Date Error"):
        validate_all_processed(buyers, tenders_corrupted, items, milestones, fail_loudly=True)
