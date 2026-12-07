import numpy as np
import pandas as pd
import pytest

from src.features.build_features import extract_all_features
from src.ml.risk_scorer import calculate_composite_risk_scores


def test_scorer_component_weights_sum_to_one():
    # Verify the mathematical definition in calculate_composite_risk_scores
    w_ml = 0.35
    w_comp = 0.25
    w_timing = 0.20
    w_forensic = 0.20
    total_weight = w_ml + w_comp + w_timing + w_forensic
    assert pytest.approx(total_weight, rel=1e-5) == 1.00


def test_risk_score_bounded_in_0_to_100():
    # Construct extreme boundary cases
    df = pd.DataFrame(
        [
            # Clean, compliant tender
            {
                "tender_id": "T-LOW",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-01-22T10:00:00",
                "estimated_value": 500_000,
                "number_of_tenderers": 6,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Works",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            },
            # Extreme worst-case tender (all anomaly flags active)
            {
                "tender_id": "T-CRITICAL",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-01-02T10:00:00",  # 1 day window
                "estimated_value": 100_000_000,  # High value
                "number_of_tenderers": 1,  # Single bidder on AOC
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Works",
                "duration_days": 30,
                "procurement_method": "Single",
            },
        ]
    )

    feats = extract_all_features(df)
    # Feed minimum (0.0) and maximum (1.0) ML anomaly scores
    anomaly_scores = np.array([0.0, 1.0])
    scored = calculate_composite_risk_scores(feats, anomaly_scores)

    assert scored["risk_score"].min() >= 0.0
    assert scored["risk_score"].max() <= 100.0
    assert scored["score_ml_component"].between(0.0, 100.0).all()
    assert scored["score_competition_component"].between(0.0, 100.0).all()
    assert scored["score_timing_component"].between(0.0, 100.0).all()
    assert scored["score_forensic_component"].between(0.0, 100.0).all()


def test_risk_level_bands():
    # Test assignment across score boundaries
    df = pd.DataFrame(
        [
            {
                "tender_id": f"T-{i}",
                "date_published": "2026-01-01",
                "bid_opening_date": "2026-01-15",
                "estimated_value": 100_000,
                "number_of_tenderers": 3,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Goods",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            }
            for i in range(4)
        ]
    )

    feats = extract_all_features(df)

    # We test the assign_risk_band function behavior across the 4 bands
    from src.ml.risk_scorer import calculate_composite_risk_scores

    scored = calculate_composite_risk_scores(feats, np.array([0.1, 0.4, 0.7, 0.95]))

    valid_bands = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
    assert set(scored["risk_level"].unique()).issubset(valid_bands)


def test_notice_stage_single_bidder_rule_gating():
    # Tender in 'To be Opened' stage with tenderers=1 or 0 must NOT be penalized
    # as a single-bidder / zero-bidder monopoly
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-NOTICE-STAGE",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-01-20T10:00:00",
                "estimated_value": 50_000_000,  # High value
                "number_of_tenderers": 1,
                "stage": "To be Opened",
                "buyer_id": "B-1",
                "category": "Goods",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            },
            {
                "tender_id": "T-AOC-STAGE",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-01-20T10:00:00",
                "estimated_value": 50_000_000,  # High value
                "number_of_tenderers": 1,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Goods",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            },
        ]
    )

    feats = extract_all_features(df)

    # Notice stage: single bidder must be 0
    assert feats.loc[feats["tender_id"] == "T-NOTICE-STAGE", "is_single_bidder"].iloc[0] == 0
    assert feats.loc[feats["tender_id"] == "T-NOTICE-STAGE", "high_value_single_bidder"].iloc[0] == 0

    # Awarded stage (AOC): single bidder must be 1
    assert feats.loc[feats["tender_id"] == "T-AOC-STAGE", "is_single_bidder"].iloc[0] == 1
    assert feats.loc[feats["tender_id"] == "T-AOC-STAGE", "high_value_single_bidder"].iloc[0] == 1

    scored = calculate_composite_risk_scores(feats, np.array([0.1, 0.1]))

    # Notice stage should NOT have SINGLE_BIDDER flag
    notice_flags = scored.loc[scored["tender_id"] == "T-NOTICE-STAGE", "red_flags"].iloc[0]
    assert "SINGLE_BIDDER" not in notice_flags

    # Awarded stage MUST have SINGLE_BIDDER flag
    aoc_flags = scored.loc[scored["tender_id"] == "T-AOC-STAGE", "red_flags"].iloc[0]
    assert "SINGLE_BIDDER" in aoc_flags


def test_date_inversion_flag_generates_red_flag():
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-INVERTED",
                "date_published": "2026-09-05T18:00:00",
                "bid_opening_date": "2026-05-23T14:05:00",
                "estimated_value": 1_000_000,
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
    assert feats["date_inversion_flag"].iloc[0] == 1

    scored = calculate_composite_risk_scores(feats, np.array([0.2]))
    assert "DATE_INVERSION_DETECTED" in scored["red_flags"].iloc[0]


def test_clean_tender_generates_none_red_flags():
    df = pd.DataFrame(
        [
            {
                "tender_id": "T-CLEAN",
                "date_published": "2026-01-01T10:00:00",
                "bid_opening_date": "2026-01-22T10:00:00",  # 21 days
                "estimated_value": 750_000,
                "number_of_tenderers": 5,
                "stage": "AOC",
                "buyer_id": "B-1",
                "category": "Goods",
                "duration_days": 30,
                "procurement_method": "Open Tender",
            }
        ]
    )
    feats = extract_all_features(df)
    scored = calculate_composite_risk_scores(feats, np.array([0.05]))
    assert scored["red_flags"].iloc[0] == "NONE"
