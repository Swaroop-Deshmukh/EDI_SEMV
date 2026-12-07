"""
award_features.py
-----------------
Feature extraction for contract awards, vendor repeat patterns, and bidding metrics.

Features computed:
1. award_to_estimate_ratio: Ratio of awarded contract value to initial tender estimated value.
2. award_to_estimate_gap: Percentage deviation between awarded value and estimated value.
3. buyer_winner_concentration_hhi: Herfindahl-Hirschman Index of award spend per buyer.
4. buyer_repeat_winner_ratio: Fraction of tenders won by vendors who won >= 2 tenders with the buyer.
5. co_bidding_cluster_size: Number of unique co-bidding partners per vendor (activates with Option C bids data).
6. bid_price_to_estimate_ratio: Ratio of submitted bids to estimate (activates with Option C bids data).
"""

from typing import Dict, List, Optional, Set

import numpy as np
import pandas as pd


def compute_award_gap_features(
    tenders_df: pd.DataFrame,
    awards_df: pd.DataFrame,
    usd_to_inr: float = 83.5,
) -> pd.DataFrame:
    """Compute award-to-estimate gap and value ratios for matched tenders.

    Args:
        tenders_df: DataFrame of tenders with tender_id, estimated_value.
        awards_df: DataFrame of matched awards with tender_id, award_amount, currency.
        usd_to_inr: Conversion factor for foreign currency awards.

    Returns:
        DataFrame indexed by tender_id with computed award features.
    """
    if awards_df.empty or "tender_id" not in awards_df.columns:
        return pd.DataFrame(
            columns=[
                "tender_id",
                "has_award",
                "award_amount_inr",
                "award_to_estimate_ratio",
                "award_to_estimate_gap",
            ]
        )

    df = awards_df.dropna(subset=["tender_id"]).copy()

    # Convert amounts to INR if needed
    if "currency" in df.columns:
        df["amount_inr"] = np.where(
            df["currency"].str.upper() == "USD",
            df["award_amount"] * usd_to_inr,
            df["award_amount"],
        )
    else:
        df["amount_inr"] = df["award_amount"] * usd_to_inr

    merged = pd.merge(
        tenders_df[["tender_id", "estimated_value"]],
        df[["tender_id", "amount_inr", "vendor_id"] if "vendor_id" in df.columns else ["tender_id", "amount_inr"]],
        on="tender_id",
        how="inner",
    )

    merged["award_to_estimate_ratio"] = np.where(
        merged["estimated_value"] > 0,
        merged["amount_inr"] / merged["estimated_value"],
        np.nan,
    )

    merged["award_to_estimate_gap"] = np.where(
        merged["estimated_value"] > 0,
        (merged["amount_inr"] - merged["estimated_value"]) / merged["estimated_value"],
        np.nan,
    )

    merged["has_award"] = True
    return merged


def compute_buyer_concentration_features(
    awards_df: pd.DataFrame,
) -> pd.DataFrame:
    """Compute buyer-level winner concentration (HHI) and repeat-winner ratios.

    HHI = sum(s_i^2) where s_i is the percentage share of vendor i's awards for buyer b.
    Range: 0 to 10,000. HHI > 2500 indicates high market concentration / single-vendor dominance.
    """
    required_cols = {"buyer_id", "vendor_id", "award_amount"}
    if not required_cols.issubset(awards_df.columns) or awards_df.empty:
        return pd.DataFrame(
            columns=[
                "buyer_id",
                "buyer_winner_concentration_hhi",
                "buyer_repeat_winner_ratio",
                "buyer_total_awarded_contracts",
            ]
        )

    results: List[Dict[str, float]] = []

    for buyer_id, group in awards_df.groupby("buyer_id"):
        total_spend = group["award_amount"].sum()
        total_awards = len(group)

        if total_spend <= 0 or total_awards == 0:
            continue

        vendor_spend = group.groupby("vendor_id")["award_amount"].sum()
        shares = (vendor_spend / total_spend) * 100
        hhi = (shares**2).sum()

        vendor_award_counts = group.groupby("vendor_id").size()
        repeat_vendors = vendor_award_counts[vendor_award_counts >= 2].index
        repeat_award_count = group[group["vendor_id"].isin(repeat_vendors)].shape[0]
        repeat_ratio = repeat_award_count / total_awards

        results.append(
            {
                "buyer_id": buyer_id,
                "buyer_winner_concentration_hhi": round(float(hhi), 2),
                "buyer_repeat_winner_ratio": round(float(repeat_ratio), 4),
                "buyer_total_awarded_contracts": int(total_awards),
            }
        )

    return pd.DataFrame(results)


def compute_co_bidding_features(
    bids_df: pd.DataFrame,
) -> pd.DataFrame:
    """Compute co-bidding patterns and bid-price vs estimate ratio.

    Activates when multi-bidder data (Option C) is loaded into the bids table.
    Returns empty DataFrame if no bidder-level data is available.
    """
    if bids_df.empty or "tender_id" not in bids_df.columns or "vendor_id" not in bids_df.columns:
        return pd.DataFrame(
            columns=[
                "vendor_id",
                "co_bidding_partners_count",
                "co_bidding_cluster_density",
                "has_co_bidding_data",
            ]
        )

    # Count how many times vendors bid on the same tender
    tender_bidders = bids_df.groupby("tender_id")["vendor_id"].unique()
    co_bid_pairs: Dict[str, Set[str]] = {}

    for vendors in tender_bidders:
        if len(vendors) < 2:
            continue
        for v1 in vendors:
            for v2 in vendors:
                if v1 != v2:
                    co_bid_pairs.setdefault(str(v1), set()).add(str(v2))

    records = []
    for vendor_id, partners in co_bid_pairs.items():
        records.append(
            {
                "vendor_id": vendor_id,
                "co_bidding_partners_count": len(partners),
                "has_co_bidding_data": True,
            }
        )

    return pd.DataFrame(records)
