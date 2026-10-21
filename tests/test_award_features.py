"""
test_award_features.py
----------------------
Unit tests for award gap, buyer winner concentration, and co-bidding features.
"""

import pandas as pd
import pytest

from src.features.award_features import (
    compute_award_gap_features,
    compute_buyer_concentration_features,
    compute_co_bidding_features,
)


def test_compute_award_gap_features():
    """Verify award-to-estimate ratio and gap calculations."""
    tenders_df = pd.DataFrame(
        [
            {"tender_id": "T1", "estimated_value": 100000.0},
            {"tender_id": "T2", "estimated_value": 500000.0},
        ]
    )

    awards_df = pd.DataFrame(
        [
            {"tender_id": "T1", "award_amount": 1000.0, "currency": "USD"},  # 1000 * 83.5 = 83500 INR
        ]
    )

    res = compute_award_gap_features(tenders_df, awards_df, usd_to_inr=83.5)
    assert len(res) == 1
    row = res.iloc[0]
    assert row["tender_id"] == "T1"
    assert row["amount_inr"] == 83500.0
    assert round(row["award_to_estimate_ratio"], 4) == 0.835
    assert round(row["award_to_estimate_gap"], 4) == -0.165


def test_compute_buyer_concentration_features():
    """Verify buyer HHI and repeat-winner ratio calculations."""
    awards_df = pd.DataFrame(
        [
            {"buyer_id": "B1", "vendor_id": "V1", "award_amount": 100000.0},
            {"buyer_id": "B1", "vendor_id": "V1", "award_amount": 100000.0},
            {"buyer_id": "B1", "vendor_id": "V2", "award_amount": 100000.0},
            {"buyer_id": "B2", "vendor_id": "V3", "award_amount": 50000.0},
        ]
    )

    res = compute_buyer_concentration_features(awards_df)
    assert len(res) == 2

    b1 = res[res["buyer_id"] == "B1"].iloc[0]
    assert b1["buyer_total_awarded_contracts"] == 3
    # V1 has 2/3 (66.7%) and V2 has 1/3 (33.3%) -> HHI approx 4444 + 1111 = 5555
    assert b1["buyer_winner_concentration_hhi"] > 5000
    # V1 is a repeat winner (2 awards out of 3 total awards -> repeat ratio = 2/3 = 0.6667)
    assert round(b1["buyer_repeat_winner_ratio"], 2) == 0.67


def test_compute_co_bidding_features_empty_and_active():
    """Verify co-bidding features handle empty inputs and active bids."""
    empty_df = pd.DataFrame()
    res_empty = compute_co_bidding_features(empty_df)
    assert res_empty.empty

    bids_df = pd.DataFrame(
        [
            {"tender_id": "T1", "vendor_id": "V1"},
            {"tender_id": "T1", "vendor_id": "V2"},
            {"tender_id": "T2", "vendor_id": "V1"},
            {"tender_id": "T2", "vendor_id": "V3"},
        ]
    )

    res = compute_co_bidding_features(bids_df)
    assert len(res) == 3
    v1_row = res[res["vendor_id"] == "V1"].iloc[0]
    assert v1_row["co_bidding_partners_count"] == 2  # V2 and V3
