import math

import numpy as np
import pandas as pd
import pytest

from src.features.benford import (
    BENFORD_FIRST_DIGIT_PROBS,
    compute_benford_features,
    extract_first_digit,
    is_suspicious_round_number,
)


def test_extract_first_digit_valid_numbers():
    assert extract_first_digit(12345) == 1
    assert extract_first_digit(987654) == 9
    assert extract_first_digit(0.0042) == 4
    assert extract_first_digit(500000.0) == 5
    assert extract_first_digit(2.71828) == 2


def test_extract_first_digit_invalids():
    assert math.isnan(extract_first_digit(0))
    assert math.isnan(extract_first_digit(-100))
    assert math.isnan(extract_first_digit(np.nan))
    assert math.isnan(extract_first_digit(None))


def test_is_suspicious_round_number():
    assert is_suspicious_round_number(1_000_000) == 1
    assert is_suspicious_round_number(500_000) == 1
    assert is_suspicious_round_number(200_000) == 1
    # Below 100k threshold should not be flagged
    assert is_suspicious_round_number(50_000) == 0
    # Non-round numbers
    assert is_suspicious_round_number(1_234_567) == 0
    assert is_suspicious_round_number(500_001) == 0
    assert is_suspicious_round_number(np.nan) == 0


def test_compute_benford_features_output_contract():
    data = {
        "buyer_id": ["B1"] * 20 + ["B2"] * 10,
        "estimated_value": [
            120000,
            150000,
            190000,
            110000,
            130000,
            140000,
            250000,
            270000,
            290000,
            310000,
            350000,
            420000,
            510000,
            620000,
            710000,
            850000,
            920000,
            1000000,
            1200000,
            1400000,
            900000,
            950000,
            980000,
            910000,
            920000,
            930000,
            940000,
            960000,
            970000,
            990000,
        ],
    }
    df = pd.DataFrame(data)
    res = compute_benford_features(df, value_col="estimated_value", buyer_col="buyer_id")

    expected_cols = [
        "first_digit",
        "is_round_number",
        "digit_benford_dev",
        "buyer_benford_mad",
        "benford_anomaly_score",
    ]
    for col in expected_cols:
        assert col in res.columns

    assert len(res) == len(df)
    assert res["benford_anomaly_score"].between(0.0, 1.0).all()
    assert res["buyer_benford_mad"].min() >= 0.0


def test_benford_theoretical_probabilities_sum_to_one():
    total_prob = sum(BENFORD_FIRST_DIGIT_PROBS.values())
    assert math.isclose(total_prob, 1.0, rel_tol=1e-3)
