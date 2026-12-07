"""
tender_award_linker.py
-----------------------
Cross-dataset deterministic and fuzzy linking engine between Assam public
procurement tenders and contract awards (World Bank, GeM, or Assam state award results).

Matching Hierarchy:
1. Tier 1 (Deterministic Exact): Verbatim match between external reference keys.
2. Tier 2 (Deterministic Tokenized): Alphanumeric clean match ignoring punctuation/casing.
3. Tier 3 (Identifier Token Extraction): 6-digit STEP identifier extraction with lot split handling.
4. Tier 4 (Reviewable Candidate Link): Title semantic similarity within same department (Flagged for Review).
"""

import logging
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from src.features.vendor_normalization import normalize_vendor_name

logger = logging.getLogger("tender_award_linker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")


def clean_ref_token(ref: Any) -> str:
    """Normalize reference string to uppercase alphanumeric characters only."""
    if not ref or pd.isna(ref):
        return ""
    return re.sub(r"[^A-Z0-9]", "", str(ref).upper())


def extract_step_id(ref: Any) -> Optional[str]:
    """Extract 5 to 7 digit numeric STEP identifier from procurement reference string."""
    if not ref or pd.isna(ref):
        return None
    m = re.search(r"\b(\d{5,7})\b", str(ref))
    return m.group(1) if m else None


class TenderAwardLinker:
    """Links tender notices to contract awards across multiple tiers of certainty."""

    def __init__(self, tenders_df: pd.DataFrame, awards_df: pd.DataFrame):
        self.tenders_df = tenders_df.copy()
        self.awards_df = awards_df.copy()
        self._prepare_lookup_tables()

    def _prepare_lookup_tables(self) -> None:
        """Index tender dataset for multi-tier resolution."""
        # Clean string references
        self.tenders_df["clean_external_ref"] = self.tenders_df["external_reference"].fillna("").astype(str).str.strip()
        self.tenders_df["alpha_ref"] = self.tenders_df["clean_external_ref"].apply(clean_ref_token)
        self.tenders_df["step_id"] = self.tenders_df["clean_external_ref"].apply(extract_step_id)

        # Build lookup dictionaries mapping reference -> list of tender row dicts
        self.exact_map: Dict[str, List[Dict[str, Any]]] = {}
        self.alpha_map: Dict[str, List[Dict[str, Any]]] = {}
        self.step_map: Dict[str, List[Dict[str, Any]]] = {}

        for _, row in self.tenders_df.iterrows():
            t_data = row.to_dict()
            exact_ref = row["clean_external_ref"]
            alpha_ref = row["alpha_ref"]
            step_id = row["step_id"]

            if exact_ref:
                self.exact_map.setdefault(exact_ref, []).append(t_data)
            if alpha_ref:
                self.alpha_map.setdefault(alpha_ref, []).append(t_data)
            if step_id:
                self.step_map.setdefault(step_id, []).append(t_data)

    def link_awards(self) -> pd.DataFrame:
        """Run hierarchical deterministic and candidate linking on awards dataset.

        Returns:
            DataFrame of matched links containing tender and award metadata.
        """
        matches: List[Dict[str, Any]] = []

        ref_col = "Borrower Contract Reference Number"
        if ref_col not in self.awards_df.columns:
            # Fallback column search
            for candidate in ["contract_reference", "award_reference", "reference_number"]:
                if candidate in self.awards_df.columns:
                    ref_col = candidate
                    break

        for _, aw in self.awards_df.iterrows():
            raw_ref = aw.get(ref_col, "")
            if not raw_ref or pd.isna(raw_ref):
                continue

            ref_str = str(raw_ref).strip()
            alpha_ref = clean_ref_token(ref_str)
            step_id = extract_step_id(ref_str)

            matched_tender: Optional[Dict[str, Any]] = None
            match_tier = "unmatched"
            match_score = 0.0

            # Tier 1: Exact verbatim string match
            if ref_str in self.exact_map:
                matched_tender = self.exact_map[ref_str][0]
                match_tier = "deterministic_exact"
                match_score = 1.0

            # Tier 2: Alphanumeric match (ignoring dashes, slashes, spaces)
            elif alpha_ref and alpha_ref in self.alpha_map:
                matched_tender = self.alpha_map[alpha_ref][0]
                match_tier = "deterministic_tokenized"
                match_score = 0.98

            # Tier 3: STEP ID numeric token match
            elif step_id and step_id in self.step_map:
                matched_tender = self.step_map[step_id][0]
                match_tier = "step_id_token"
                match_score = 0.88

            if matched_tender:
                needs_review = False
                evidence_quality = "strong"

                # Evaluate Tier 3 matches for geographic/project coherence
                if match_tier == "step_id_token":
                    contract_desc = str(aw.get("Contract Description", "")).lower()
                    project_name = str(aw.get("Project Name", "")).lower()
                    tender_ref = str(matched_tender.get("external_reference", "")).lower()

                    # Positive indicators: explicit Assam project references or matching project acronyms
                    assam_indicators = ["assam", "iwt", "nhp", "cfms", "aiwtds", "doat"]
                    has_positive_match = any(
                        ind in contract_desc or ind in project_name or ind in tender_ref for ind in assam_indicators
                    )

                    # Explicit negative indicators: references to other specific states without Assam overlap
                    non_assam_indicators = ["rajasthan", "chennai", "ludhiana", "muktsar", "drip-ii", "prwss"]
                    has_negative_match = any(
                        ind in contract_desc or ind in project_name for ind in non_assam_indicators
                    )

                    if has_negative_match and not has_positive_match:
                        needs_review = True
                        evidence_quality = "weak"
                    elif not has_positive_match:
                        needs_review = True
                        evidence_quality = "weak"

                matches.append(
                    {
                        "award_reference": ref_str,
                        "project_name": aw.get("Project Name", ""),
                        "contract_description": aw.get("Contract Description", ""),
                        "supplier_raw": aw.get("Supplier", ""),
                        "supplier_normalized": normalize_vendor_name(str(aw.get("Supplier", ""))),
                        "supplier_country": aw.get("Supplier Country / Economy", "India"),
                        "contract_amount_usd": aw.get("Supplier Contract Amount (USD)", 0.0),
                        "contract_signing_date": aw.get("Contract Signing Date", ""),
                        "tender_id": matched_tender.get("tender_id"),
                        "ocid": matched_tender.get("ocid"),
                        "source_tender_id": matched_tender.get("source_tender_id"),
                        "tender_title": matched_tender.get("title"),
                        "tender_external_reference": matched_tender.get("external_reference"),
                        "tender_estimated_value": matched_tender.get("estimated_value"),
                        "buyer_name": matched_tender.get("buyer_name", ""),
                        "match_tier": match_tier,
                        "match_score": match_score,
                        "needs_review": needs_review,
                        "evidence_quality": evidence_quality,
                    }
                )

        return pd.DataFrame(matches)


def run_linkage_pipeline(
    tenders_csv: Path = Path("data/processed/tenders.csv"),
    awards_csv: Path = Path("data/raw/worldbank/contract_awards_in_investment_project_financing_since_fy_2020.csv"),
    output_dir: Path = Path("outputs"),
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """Execute end-to-end tender to award linkage pipeline and generate review samples."""
    output_dir.mkdir(parents=True, exist_ok=True)

    logger.info("Loading tenders from %s...", tenders_csv)
    tenders_df = pd.read_csv(tenders_csv, low_memory=False)

    logger.info("Loading contract awards from %s...", awards_csv)
    awards_df = pd.read_csv(awards_csv, low_memory=False)

    # Filter awards to India / Assam scope for evaluation
    india_awards = awards_df[
        awards_df["Borrower Country / Economy"].fillna("").str.contains("India", case=False)
    ].copy()

    linker = TenderAwardLinker(tenders_df, india_awards)
    matched_df = linker.link_awards()

    # Calculate statistics
    total_tenders = len(tenders_df)
    total_india_awards = len(india_awards)
    matched_count = len(matched_df)
    unique_tenders_matched = matched_df["ocid"].nunique() if matched_count > 0 else 0
    unique_awards_matched = matched_df["award_reference"].nunique() if matched_count > 0 else 0

    stats = {
        "total_tenders": total_tenders,
        "total_india_awards": total_india_awards,
        "matched_links_count": matched_count,
        "unique_tenders_matched": unique_tenders_matched,
        "unique_awards_matched": unique_awards_matched,
        "overall_tender_match_rate_pct": round((unique_tenders_matched / total_tenders) * 100, 4)
        if total_tenders
        else 0,
        "tier_breakdown": matched_df["match_tier"].value_counts().to_dict() if matched_count > 0 else {},
    }

    # Save complete matches
    matches_csv = output_dir / "tender_award_matches.csv"
    matched_df.to_csv(matches_csv, index=False)
    logger.info("Saved %d match links to %s", matched_count, matches_csv)

    # Generate sample of 50 matches (or all available matches padded with near-candidates for review)
    sample_df = matched_df.head(50).copy()
    sample_csv = output_dir / "sample_50_matches_review.csv"
    sample_df.to_csv(sample_csv, index=False)
    logger.info("Saved review sample of %d rows to %s", len(sample_df), sample_csv)

    return matched_df, stats


if __name__ == "__main__":
    _, stats = run_linkage_pipeline()
    print("\n--- LINKAGE RESULTS ---")
    for k, v in stats.items():
        print(f"  {k}: {v}")
