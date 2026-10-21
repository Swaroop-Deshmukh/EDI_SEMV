import numpy as np
import pandas as pd
import pytest

from src.features.build_features import extract_all_features


def test_normal_submission_window():
    # Notice published on 2026-01-01, opening on 2026-01-15 -> 14 days
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-NORMAL",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-01-15T10:00:00",
                "estimated_value": 1_000_000,
                "number_of_tenderers": 4,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Works",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            }
        ]
    )

    feats = extract_all_features(df)

    assert pytest.approx(feats["submission_window_days"].iloc[0], rel=1e-2) == 14.0
    assert feats["date_inversion_flag"].iloc[0] == 0
    assert feats["is_rushed_submission"].iloc[0] == 0
    assert feats["is_extremely_short_submission"].iloc[0] == 0
    assert feats["is_abnormally_long_window"].iloc[0] == 0


def test_inverted_submission_window_is_null_not_clipped_to_zero():
    # Bid opening date precedes publication date (e.g. Sept 5 published vs May 23 opening)
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-INVERTED",
                "date_published": "2026-09-05T18:00:00",
                "bid_opening_date": "2026-05-23T14:05:00",
                "estimated_value": 2_000_000,
                "number_of_tenderers": 3,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Works",
                "duration_days": 180,
                "procurement_method": "Open Tender",
            }
        ]
    )

    feats = extract_all_features(df)

    # Must be NULL (NaN), NOT negative, and NOT clipped to 0
    assert pd.isna(feats["submission_window_days"].iloc[0])
    # Inversion flag must be 1
    assert feats["date_inversion_flag"].iloc[0] == 1
    # Timing flags must NOT be triggered on inverted dates
    assert feats["is_rushed_submission"].iloc[0] == 0
    assert feats["is_extremely_short_submission"].iloc[0] == 0
    assert feats["is_abnormally_long_window"].iloc[0] == 0
    # Imputed window for model must be valid non-null positive number
    assert pd.notna(feats["submission_window_days_imputed"].iloc[0])
    assert feats["submission_window_days_imputed"].iloc[0] > 0


def test_missing_date_handling():
    # One or both dates missing
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-NODATE",
                "date_published": None,
                "bid_opening_date": "2026-01-15T10:00:00",
                "estimated_value": 500_000,
                "number_of_tenderers": 3,
                "stage": "To be Opened",
                "buyer_id": "B-1",
                "category": "Goods",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            }
        ]
    )

    feats = extract_all_features(df)

    assert pd.isna(feats["submission_window_days"].iloc[0])
    assert feats["date_inversion_flag"].iloc[0] == 0
    assert feats["is_rushed_submission"].iloc[0] == 0
    assert feats["is_extremely_short_submission"].iloc[0] == 0


def test_genuinely_compressed_submission_window():
    # 2-day valid submission window (Jan 10 to Jan 12)
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-COMPRESSED",
                "date_published": "2026-01-10T10:00:00",
                "bid_opening_date": "2026-01-12T10:00:00",
                "estimated_value": 15_000_000,
                "number_of_tenderers": 1,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Works",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            }
        ]
    )

    feats = extract_all_features(df)

    assert pytest.approx(feats["submission_window_days"].iloc[0], rel=1e-2) == 2.0
    assert feats["date_inversion_flag"].iloc[0] == 0
    assert feats["is_rushed_submission"].iloc[0] == 1
    assert feats["is_extremely_short_submission"].iloc[0] == 1


def test_abnormally_long_submission_window():
    # 200-day valid submission window
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-LONG",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-07-20T10:00:00",
                "estimated_value": 1_000_000,
                "number_of_tenderers": 5,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Goods",
                "duration_days": 180,
                "procurement_method": "Open Tender",
            }
        ]
    )

    feats = extract_all_features(df)

    assert feats["submission_window_days"].iloc[0] > 180.0
    assert feats["is_abnormally_long_window"].iloc[0] == 1
    assert feats["is_extremely_short_submission"].iloc[0] == 0
