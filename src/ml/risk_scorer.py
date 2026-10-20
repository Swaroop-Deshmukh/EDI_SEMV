"""
risk_scorer.py
--------------
Composite risk calculation engine for public procurement anomaly detection.
Combines unsupervised ML anomaly scores, procedural rules, timing metrics,
and forensic heuristics into a calibrated 0-100 risk index.

All scoring weights, rule point assignments, and risk band cutoffs are loaded
dynamically from config/pipeline.yaml via src.config.
"""

import numpy as np
import pandas as pd
from src.config import config


def calculate_composite_risk_scores(
    features_df: pd.DataFrame,
    iso_anomaly_scores: np.ndarray,
    scoring_cfg=None,
) -> pd.DataFrame:
    """
    Computes a calibrated 0-100 composite procurement risk score by combining:
      - ML Anomaly Detection (Isolation Forest)
      - Competition & Procedural Integrity Indicators
      - Timing & Calendar Deviations
      - Contract Splitting & Benford Forensic Indicators
    """
    cfg = scoring_cfg or config.scoring
    w = cfg.weights
    r = cfg.rules
    rb = cfg.risk_bands

    df = features_df.copy()
    df["ml_anomaly_score"] = iso_anomaly_scores

    # -------------------------------------------------------------
    # 1. Component Scores (0 to 100)
    # -------------------------------------------------------------

    # ML Component (0 - 100)
    ml_comp = df["ml_anomaly_score"] * 100.0

    # Competition Component (0 - 100)
    comp_score = (
        df["is_single_bidder"] * r.competition.single_bidder
        + df["is_zero_bidder"] * r.competition.zero_bidder
        + df["high_value_single_bidder"] * r.competition.high_value_single_bidder
        + df["method_risk_weight"] * r.competition.method_risk_weight
    )
    comp_comp = np.clip(comp_score, 0.0, 100.0)

    # Timing & Process Component (0 - 100)
    inversion_series = df["date_inversion_flag"] if "date_inversion_flag" in df.columns else 0.0
    timing_score = (
        df["is_extremely_short_submission"] * r.timing.extremely_short_submission
        + (df["is_rushed_submission"] & (~df["is_extremely_short_submission"].astype(bool))) * r.timing.rushed_submission
        + inversion_series * r.timing.date_inversion
        + df["is_published_weekend"] * r.timing.published_weekend
        + df["is_abnormally_long_window"] * r.timing.abnormally_long_window
    )
    timing_comp = np.clip(timing_score, 0.0, 100.0)

    # Forensic & Splitting Component (0 - 100)
    forensic_score = (
        df["benford_anomaly_score"] * r.forensic.benford_anomaly
        + df["splitting_risk_score"] * r.forensic.splitting_risk
        + (df["buyer_value_zscore"] > r.forensic.buyer_zscore_cutoff).astype(int) * r.forensic.buyer_zscore_high
        + (df["category_value_zscore"] > r.forensic.category_zscore_cutoff).astype(int) * r.forensic.category_zscore_high
    )
    forensic_comp = np.clip(forensic_score, 0.0, 100.0)

    # -------------------------------------------------------------
    # 2. Weighted Overall Composite Risk Score (0 - 100)
    # -------------------------------------------------------------
    composite_risk = (
        w.model * ml_comp
        + w.procurement * comp_comp
        + w.timing * timing_comp
        + w.forensic * forensic_comp
    )

    df["risk_score"] = np.round(np.clip(composite_risk, 0.0, 100.0), 1)
    df["score_ml_component"] = np.round(ml_comp, 1)
    df["score_competition_component"] = np.round(comp_comp, 1)
    df["score_timing_component"] = np.round(timing_comp, 1)
    df["score_forensic_component"] = np.round(forensic_comp, 1)

    # -------------------------------------------------------------
    # 3. Risk Band Categorization (Low / Medium / High / Critical)
    # -------------------------------------------------------------
    def assign_risk_band(score):
        if score >= rb.critical_cutoff:
            return "Critical"
        elif score >= rb.high_cutoff:
            return "High"
        elif score >= rb.medium_cutoff:
            return "Medium"
        else:
            return "Low"

    df["risk_band"] = df["risk_score"].apply(assign_risk_band)
    df["risk_level"] = df["risk_band"].str.upper()

    # -------------------------------------------------------------
    # 4. Red Flag Tags Generation
    # -------------------------------------------------------------
    def generate_red_flags(row):
        flags = []
        if row.get("is_single_bidder", 0) == 1:
            flags.append("SINGLE_BIDDER")
        if row.get("is_zero_bidder", 0) == 1:
            flags.append("ZERO_BIDDERS")
        if row.get("high_value_single_bidder", 0) == 1:
            flags.append("HIGH_VALUE_SINGLE_BIDDER")
        if row.get("is_extremely_short_submission", 0) == 1:
            flags.append("SUBMISSION_WINDOW_UNDER_3D")
        elif row.get("is_rushed_submission", 0) == 1:
            flags.append("RUSHED_SUBMISSION_WINDOW")
        if row.get("date_inversion_flag", 0) == 1:
            flags.append("DATE_INVERSION_DETECTED")
        if row.get("is_published_weekend", 0) == 1:
            flags.append("WEEKEND_PUBLICATION")
        if row.get("near_threshold_flag", 0) == 1:
            flags.append("NEAR_STATUTORY_THRESHOLD")
        if row.get("splitting_risk_score", 0) > 0.5:
            flags.append("POTENTIAL_CONTRACT_SPLITTING")
        if row.get("benford_anomaly_score", 0) > 0.6:
            flags.append("BENFORD_LAW_DEVIATION")
        if row.get("buyer_value_zscore", 0) > 2.5:
            flags.append("ABNORMAL_HIGH_VALUE_FOR_BUYER")
        if row.get("is_single_procurement_method", 0) == 1:
            flags.append("DIRECT_SINGLE_SOURCING")

        return "; ".join(flags) if flags else "NONE"

    df["red_flags"] = df.apply(generate_red_flags, axis=1)

    return df
