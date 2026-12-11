"""Structured 8-dimension procurement risk checks with explicit Flagged / No Flag / Insufficient Data status."""

from datetime import timedelta
from typing import List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.db.models import Award, Bid, Item, ScoreDriver, Tender, TenderScore, Vendor
from backend.schemas.tender import RiskCheckItem

POST_OPENING_STAGES = {"award", "contract", "complete", "implementation", "evaluation"}
STATUTORY_THRESHOLDS_INR = [2_500_000.0, 5_000_000.0, 10_000_000.0]


def _parse_flags(raw: Optional[str]) -> set[str]:
    if not raw:
        return set()
    return {part.strip().upper() for part in raw.split(";") if part.strip() and part.strip().upper() != "NONE"}


def compute_tender_risk_checks(
    db: Session,
    tender: Tender,
    score: Optional[TenderScore],
    drivers: List[ScoreDriver],
    items: List[Item],
) -> List[RiskCheckItem]:
    """Evaluate all 8 statutory/forensic procurement checks without fabricating missing records."""
    flags = _parse_flags(score.red_flags if score else None)
    driver_names = {d.feature.lower(): d for d in drivers}
    est_val = float(tender.estimated_value) if tender.estimated_value is not None else None
    awards: List[Award] = list(getattr(tender, "awards", []) or [])
    bids: List[Bid] = list(getattr(tender, "bids", []) or [])

    checks: List[RiskCheckItem] = []

    # 1. Suspicious Pricing
    if est_val is None or est_val <= 0:
        checks.append(
            RiskCheckItem(
                key="suspicious_pricing",
                name="Suspicious Pricing",
                status="Insufficient Data",
                evidence="Estimated tender value is missing or zero; price-outlier and Benford checks cannot be computed.",
                metric=None,
            )
        )
    else:
        pricing_signals = []
        if "ABNORMAL_HIGH_VALUE_FOR_BUYER" in flags:
            pricing_signals.append("buyer value z-score > 2.5")
        if "BENFORD_LAW_DEVIATION" in flags:
            pricing_signals.append("Benford's Law first-digit deviation")
        for key in ("buyer_value_zscore", "category_value_zscore", "benford_anomaly_score"):
            if key in driver_names and "increases" in (driver_names[key].direction or "").lower():
                pricing_signals.append(f"SHAP driver: {driver_names[key].feature_name or key}")
        if score and score.score_forensic_component is not None and float(score.score_forensic_component) >= 50.0:
            pricing_signals.append(f"forensic component {float(score.score_forensic_component):.1f}/100")

        if pricing_signals:
            checks.append(
                RiskCheckItem(
                    key="suspicious_pricing",
                    name="Suspicious Pricing",
                    status="Flagged",
                    evidence=f"Estimated value INR {est_val:,.0f} flagged for: {'; '.join(dict.fromkeys(pricing_signals))}.",
                    metric=f"INR {est_val / 1e5:.2f} L",
                )
            )
        else:
            checks.append(
                RiskCheckItem(
                    key="suspicious_pricing",
                    name="Suspicious Pricing",
                    status="No Flag",
                    evidence=f"Estimated value INR {est_val:,.0f} shows no buyer/category outlier or Benford digit anomaly.",
                    metric=f"INR {est_val / 1e5:.2f} L",
                )
            )

    # 2. Duplicate Vendors
    linked_vendor_ids = {a.vendor_id for a in awards if a.vendor_id} | {b.vendor_id for b in bids if b.vendor_id}
    if not linked_vendor_ids:
        checks.append(
            RiskCheckItem(
                key="duplicate_vendors",
                name="Duplicate Vendors",
                status="Insufficient Data",
                evidence="No vendor award or bid records are linked to this tender notice for entity deduplication.",
                metric=None,
            )
        )
    else:
        vendor_rows = db.query(Vendor).filter(Vendor.vendor_id.in_(list(linked_vendor_ids))).all()
        low_conf = [v for v in vendor_rows if (v.match_confidence or 1.0) < 0.90]
        dup_norm = (
            db.query(Vendor.normalized_name, func.count(Vendor.vendor_id))
            .filter(Vendor.normalized_name.in_([v.normalized_name for v in vendor_rows]))
            .group_by(Vendor.normalized_name)
            .having(func.count(Vendor.vendor_id) > 1)
            .all()
        )
        if low_conf or dup_norm:
            checks.append(
                RiskCheckItem(
                    key="duplicate_vendors",
                    name="Duplicate Vendors",
                    status="Flagged",
                    evidence=(
                        f"Matched {len(vendor_rows)} vendor(s); detected {len(dup_norm)} duplicate normalized name cluster(s) "
                        f"and {len(low_conf)} low-confidence (<0.90) match(es)."
                    ),
                    metric=f"{len(vendor_rows)} vendor(s)",
                )
            )
        else:
            names = ", ".join(v.normalized_name for v in vendor_rows[:3])
            checks.append(
                RiskCheckItem(
                    key="duplicate_vendors",
                    name="Duplicate Vendors",
                    status="No Flag",
                    evidence=f"Linked vendor ({names}) resolves cleanly with no duplicate normalized name clusters.",
                    metric=f"{len(vendor_rows)} vendor(s)",
                )
            )

    # 3. Bid-Rigging Indicators
    if not bids:
        checks.append(
            RiskCheckItem(
                key="bid_rigging",
                name="Bid-Rigging Indicators",
                status="Insufficient Data",
                evidence="Multi-bidder submission roster (`bids` table) is absent in the source OCDS feed; co-bidding and cover-bid checks require full bidder rosters.",
                metric=None,
            )
        )
    else:
        bid_amounts = sorted(float(b.bid_amount) for b in bids if b.bid_amount is not None and float(b.bid_amount) > 0)
        close_pair = False
        if len(bid_amounts) >= 2 and bid_amounts[0] > 0:
            spread = (bid_amounts[1] - bid_amounts[0]) / bid_amounts[0]
            close_pair = spread <= 0.02
        if close_pair:
            checks.append(
                RiskCheckItem(
                    key="bid_rigging",
                    name="Bid-Rigging Indicators",
                    status="Flagged",
                    evidence=f"Top two bids out of {len(bids)} submissions are within 2% of each other (cover-bidding indicator).",
                    metric=f"{len(bids)} bids",
                )
            )
        else:
            checks.append(
                RiskCheckItem(
                    key="bid_rigging",
                    name="Bid-Rigging Indicators",
                    status="No Flag",
                    evidence=f"Evaluated {len(bids)} bid submission(s) with no tight price-clustering signal.",
                    metric=f"{len(bids)} bids",
                )
            )

    # 4. Inflated Invoices
    priced_items = [it for it in items if it.unit_price is not None and float(it.unit_price) > 0]
    award_inr_values = [float(a.award_amount_inr) for a in awards if a.award_amount_inr is not None and float(a.award_amount_inr) > 0]
    if not award_inr_values and not priced_items:
        checks.append(
            RiskCheckItem(
                key="inflated_invoices",
                name="Inflated Invoices",
                status="Insufficient Data",
                evidence="No post-award invoice or itemized unit-price records are linked. Upload an invoice in Document Analysis to check amount variance.",
                metric=None,
            )
        )
    else:
        inflated_reasons = []
        if est_val and est_val > 0 and award_inr_values:
            max_award = max(award_inr_values)
            ratio = max_award / est_val
            if ratio > 1.20:
                inflated_reasons.append(f"award INR {max_award:,.0f} exceeds estimate INR {est_val:,.0f} by {(ratio - 1) * 100:.1f}%")
        if priced_items and est_val and est_val > 0:
            item_sum = sum(float(it.unit_price) * float(it.quantity or 1.0) for it in priced_items)
            if item_sum > est_val * 1.25:
                inflated_reasons.append(f"line-item sum INR {item_sum:,.0f} exceeds estimate by {((item_sum / est_val) - 1) * 100:.1f}%")

        if inflated_reasons:
            checks.append(
                RiskCheckItem(
                    key="inflated_invoices",
                    name="Inflated Invoices",
                    status="Flagged",
                    evidence="; ".join(inflated_reasons).capitalize() + ".",
                    metric=f"{len(priced_items)} item(s)",
                )
            )
        else:
            checks.append(
                RiskCheckItem(
                    key="inflated_invoices",
                    name="Inflated Invoices",
                    status="No Flag",
                    evidence="Available award/line-item amounts do not exceed the estimated tender value by >20%.",
                    metric=f"{len(priced_items)} item(s)",
                )
            )

    # 5. Contract Splitting
    if est_val is None or est_val <= 0 or tender.date_published is None:
        checks.append(
            RiskCheckItem(
                key="contract_splitting",
                name="Contract Splitting",
                status="Insufficient Data",
                evidence="Estimated value or publication timestamp is missing; threshold-proximity and temporal burst splitting checks cannot run.",
                metric=None,
            )
        )
    else:
        near_thresh = any(0.85 * th <= est_val < th for th in STATUTORY_THRESHOLDS_INR)
        window_start = tender.date_published - timedelta(days=14)
        window_end = tender.date_published + timedelta(days=14)
        burst_count = (
            db.query(func.count(Tender.tender_id))
            .filter(
                Tender.buyer_id == tender.buyer_id,
                Tender.category == tender.category,
                Tender.date_published >= window_start,
                Tender.date_published <= window_end,
                Tender.tender_id != tender.tender_id,
            )
            .scalar()
            or 0
        )
        split_flagged = (
            "POTENTIAL_CONTRACT_SPLITTING" in flags
            or "NEAR_STATUTORY_THRESHOLD" in flags
            or (near_thresh and burst_count >= 2)
        )
        if split_flagged:
            checks.append(
                RiskCheckItem(
                    key="contract_splitting",
                    name="Contract Splitting",
                    status="Flagged",
                    evidence=(
                        f"Estimated value INR {est_val / 1e5:.2f} L with {burst_count} same-buyer, same-category "
                        "tender(s) published within +/-14 days"
                        + (" (near statutory open-tender threshold)." if near_thresh else ".")
                    ),
                    metric=f"{burst_count} nearby",
                )
            )
        else:
            checks.append(
                RiskCheckItem(
                    key="contract_splitting",
                    name="Contract Splitting",
                    status="No Flag",
                    evidence=f"{burst_count} same-buyer, same-category tender(s) within +/-14 days; no threshold-splitting pattern triggered.",
                    metric=f"{burst_count} nearby",
                )
            )

    # 6. Conflicts of Interest
    checks.append(
        RiskCheckItem(
            key="conflicts_of_interest",
            name="Conflicts of Interest",
            status="Insufficient Data",
            evidence="Statutory beneficial ownership, director DIN, PAN/GSTIN, and shared address/bank/IP records are absent in the OCDS feed.",
            metric=None,
        )
    )

    # 7. Single Bidders
    stage_lower = (tender.stage or "").strip().lower()
    if tender.number_of_tenderers is None:
        checks.append(
            RiskCheckItem(
                key="single_bidders",
                name="Single Bidders",
                status="Insufficient Data",
                evidence="Participant count (`number_of_tenderers`) is not recorded in this notice.",
                metric=None,
            )
        )
    elif stage_lower not in POST_OPENING_STAGES and tender.number_of_tenderers <= 1:
        checks.append(
            RiskCheckItem(
                key="single_bidders",
                name="Single Bidders",
                status="Insufficient Data",
                evidence=f"Notice stage is `{tender.stage or 'Unknown'}` (pre-opening); single-bidder check applies only after bid opening.",
                metric=f"{tender.number_of_tenderers} recorded",
            )
        )
    elif "SINGLE_BIDDER" in flags or "HIGH_VALUE_SINGLE_BIDDER" in flags or "ZERO_BIDDERS" in flags or tender.number_of_tenderers <= 1:
        checks.append(
            RiskCheckItem(
                key="single_bidders",
                name="Single Bidders",
                status="Flagged",
                evidence=f"Post-opening stage `{tender.stage}` recorded {tender.number_of_tenderers} participant(s).",
                metric=f"{tender.number_of_tenderers} bidder(s)",
            )
        )
    else:
        checks.append(
            RiskCheckItem(
                key="single_bidders",
                name="Single Bidders",
                status="No Flag",
                evidence=f"Recorded {tender.number_of_tenderers} participating bidder(s).",
                metric=f"{tender.number_of_tenderers} bidder(s)",
            )
        )

    # 8. Procedural Anomalies
    if tender.date_published is None and tender.bid_opening_date is None and (not tender.procurement_method or tender.procurement_method == "Unknown"):
        checks.append(
            RiskCheckItem(
                key="procedural_anomalies",
                name="Procedural Anomalies",
                status="Insufficient Data",
                evidence="Publication date, bid opening date, and procurement method are all missing.",
                metric=None,
            )
        )
    else:
        proc_issues = []
        sub_days = None
        if tender.date_published is not None and tender.bid_opening_date is not None:
            sub_days = (tender.bid_opening_date - tender.date_published).total_seconds() / 86400.0
            if sub_days < 0:
                proc_issues.append(f"date inversion (bid opening {abs(sub_days):.1f}d before publication)")
            elif sub_days < 3:
                proc_issues.append(f"extremely short submission window ({sub_days:.1f} days)")
            elif sub_days < 7:
                proc_issues.append(f"compressed submission window ({sub_days:.1f} days)")
            elif sub_days > 180:
                proc_issues.append(f"abnormally extended window ({sub_days:.1f} days)")
        if tender.date_published is not None and tender.date_published.weekday() >= 5:
            proc_issues.append("published on weekend")
        if tender.procurement_method and "single" in tender.procurement_method.lower():
            proc_issues.append(f"direct/single-source method ({tender.procurement_method})")
        for f_code in ("DATE_INVERSION_DETECTED", "SUBMISSION_WINDOW_UNDER_3D", "RUSHED_SUBMISSION_WINDOW", "WEEKEND_PUBLICATION", "DIRECT_SINGLE_SOURCING"):
            if f_code in flags and f_code.lower().replace("_", " ") not in " ".join(proc_issues).lower():
                proc_issues.append(f_code)

        if proc_issues:
            checks.append(
                RiskCheckItem(
                    key="procedural_anomalies",
                    name="Procedural Anomalies",
                    status="Flagged",
                    evidence=f"Method `{tender.procurement_method or 'Unknown'}`: {'; '.join(proc_issues)}.",
                    metric=f"{sub_days:.1f}d window" if sub_days is not None else tender.procurement_method,
                )
            )
        else:
            checks.append(
                RiskCheckItem(
                    key="procedural_anomalies",
                    name="Procedural Anomalies",
                    status="No Flag",
                    evidence=(
                        f"Method `{tender.procurement_method or 'Unknown'}`"
                        + (f" with {sub_days:.1f}-day submission window" if sub_days is not None else "")
                        + " shows no procedural timing anomaly."
                    ),
                    metric=f"{sub_days:.1f}d window" if sub_days is not None else tender.procurement_method,
                )
            )

    return checks
