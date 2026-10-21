import numpy as np
import pandas as pd
import pytest

from src.features.contract_splitting import (
    COMMON_THRESHOLDS_INR,
    check_near_threshold,
    compute_contract_splitting_features,
)


def test_check_near_threshold_positive_cases():
    # 5 Lakhs (500,000) threshold: 10% below is [450,000, 499,500]
    is_near, dist = check_near_threshold(485_000)
    assert is_near == 1
    assert 0.0 < dist <= 0.10

    # 50 Lakhs (5,000,000) threshold: near threshold
    is_near, dist = check_near_threshold(4_920_000)
    assert is_near == 1
    assert 0.0 < dist <= 0.10


def test_check_near_threshold_negative_cases():
    # Above threshold
    is_near, dist = check_near_threshold(505_000)
    assert is_near == 0
    assert dist == 0.0

    # Far below threshold (e.g. 300,000 is 40% below 500,000)
    is_near, dist = check_near_threshold(300_000)
    assert is_near == 0
    assert dist == 0.0

    # Zero / Negative / NaN
    assert check_near_threshold(0)[0] == 0
    assert check_near_threshold(-50_000)[0] == 0
    assert check_near_threshold(np.nan)[0] == 0


def test_compute_contract_splitting_temporal_burst():
    # 3 tenders by same buyer in same category within 7 days, near threshold
    df = pd.DataFrame(
        {
            "buyer_id": ["B_ALPHA", "B_ALPHA", "B_ALPHA", "B_BETA"],
            "category": ["Works", "Works", "Works", "Works"],
            "date_published": [
                "2026-01-10T10:00:00",
                "2026-01-15T12:00:00",
                "2026-01-18T14:00:00",
                "2026-01-12T10:00:00",  # Different buyer, same date window
            ],
            "estimated_value": [490_000, 492_000, 488_000, 490_000],
        }
    )

    res = compute_contract_splitting_features(
        df,
        buyer_col="buyer_id",
        date_col="date_published",
        val_col="estimated_value",
        cat_col="category",
        window_days=14,
    )

    # Check that required output columns are present
    expected_cols = [
        "near_threshold_flag",
        "threshold_distance_ratio",
        "buyer_same_cat_recent_count",
        "buyer_same_cat_recent_sum",
        "splitting_risk_score",
    ]
    for col in expected_cols:
        assert col in res.columns

    # All near threshold
    assert (res["near_threshold_flag"] == 1).all()
    # B_ALPHA tenders should see 2 other recent tenders
    b_alpha_counts = res.loc[df["buyer_id"] == "B_ALPHA", "buyer_same_cat_recent_count"]
    assert (b_alpha_counts == 2).all()
    # B_BETA tender should see 0 other recent tenders from B_BETA
    b_beta_count = res.loc[df["buyer_id"] == "B_BETA", "buyer_same_cat_recent_count"].iloc[0]
    assert b_beta_count == 0


def test_splitting_risk_score_bounded():
    df = pd.DataFrame(
        {
            "buyer_id": ["B1", "B1", "B2"],
            "category": ["Goods", "Goods", "Services"],
            "date_published": ["2026-02-01", "2026-02-05", "2026-02-01"],
            "estimated_value": [4_950_000, 4_980_000, 100_000],
        }
    )
    res = compute_contract_splitting_features(df)
    assert res["splitting_risk_score"].between(0.0, 1.0).all()
    # Tenders near threshold with clustered activity must have higher risk than isolated low-value
    assert res["splitting_risk_score"].iloc[0] > res["splitting_risk_score"].iloc[2]
