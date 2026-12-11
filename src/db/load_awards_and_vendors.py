"""
load_awards_and_vendors.py
--------------------------
Ingests contract awards and vendors into PostgreSQL database.

Supports:
- Option A: World Bank IPF Contract Awards (single-winner awards)
- Option C: State e-Procurement Award Results / GeM (when provided)
Ensures every row has an explicit `source` column and maintains normalized vendor identities.
"""

import logging
import os
import sys
from pathlib import Path
from typing import Any, Dict, Optional
from uuid import uuid4

import pandas as pd
from sqlalchemy.orm import Session

from backend.db.models import Award, Tender, Vendor
from backend.db.session import SessionLocal
from src.currency import get_usd_to_inr_rate
from src.features.tender_award_linker import run_linkage_pipeline
from src.features.vendor_normalization import normalize_vendor_name

logger = logging.getLogger("load_awards_and_vendors")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")


def _load_india_awards_dataframe(
    awards_csv: Path,
    contracts_csv: Path,
    suppliers_csv: Path,
) -> pd.DataFrame:
    """Load India contract awards from raw World Bank CSV or processed contracts/suppliers CSVs."""
    if awards_csv.exists():
        logger.info("Loading awards from raw CSV %s...", awards_csv)
        awards_raw = pd.read_csv(awards_csv, low_memory=False)
        return awards_raw[
            awards_raw["Borrower Country / Economy"].fillna("").str.contains("India", case=False)
        ].copy()

    if not contracts_csv.exists() or not suppliers_csv.exists():
        raise FileNotFoundError(
            f"Neither raw World Bank CSV ({awards_csv}) nor processed CSVs "
            f"({contracts_csv}, {suppliers_csv}) were found."
        )

    logger.info("Raw World Bank CSV not found; loading from %s and %s...", contracts_csv, suppliers_csv)
    contracts_df = pd.read_csv(contracts_csv, low_memory=False)
    suppliers_df = pd.read_csv(suppliers_csv, low_memory=False)

    india_contracts = contracts_df[
        contracts_df["borrower_country"].fillna("").str.contains("India", case=False)
    ].copy()
    india_contracts["supplier_id"] = india_contracts["supplier_id"].fillna("").astype(str).str.strip()
    suppliers_df["supplier_id"] = suppliers_df["supplier_id"].fillna("").astype(str).str.strip()
    suppliers_dedup = suppliers_df.drop_duplicates(subset=["supplier_id"])

    merged = india_contracts.merge(suppliers_dedup, on="supplier_id", how="left")
    merged = merged.rename(
        columns={
            "supplier_name": "Supplier",
            "country": "Supplier Country / Economy",
            "country_code": "Supplier Country / Economy Code",
            "supplier_id": "Supplier ID",
            "borrower_contract_reference_number": "Borrower Contract Reference Number",
            "contract_description": "Contract Description",
            "contract_signing_date": "Contract Signing Date",
            "contract_amount_usd": "Supplier Contract Amount (USD)",
            "project_id": "Project ID",
            "project_name": "Project Name",
            "wb_contract_number": "WB Contract Number",
            "procurement_method": "Procurement Method",
            "procurement_category": "Procurement Category",
        }
    )
    return merged


def load_worldbank_awards_and_vendors(
    awards_csv: Path = Path("data/raw/worldbank/contract_awards_in_investment_project_financing_since_fy_2020.csv"),
    tenders_csv: Path = Path("data/processed/tenders.csv"),
    contracts_csv: Path = Path("data/processed/contracts.csv"),
    suppliers_csv: Path = Path("data/processed/suppliers.csv"),
    batch_size: int = 1000,
    db: Optional[Session] = None,
) -> Dict[str, int]:
    """Ingest World Bank contract awards, link against state tenders, and persist to PostgreSQL."""
    owns_session = db is None
    if db is None:
        db = SessionLocal()

    try:
        india_awards = _load_india_awards_dataframe(awards_csv, contracts_csv, suppliers_csv)
        logger.info("Processing %d India contract awards for ingestion...", len(india_awards))

        # Run linkage pipeline using the loaded India awards DataFrame
        logger.info("Running linkage pipeline between tenders and World Bank awards...")
        from src.features.tender_award_linker import TenderAwardLinker

        tenders_df = pd.read_csv(tenders_csv, low_memory=False)
        linker = TenderAwardLinker(tenders_df, india_awards)
        matched_df = linker.link_awards()
        unique_tenders_matched = int(matched_df["ocid"].nunique()) if not matched_df.empty else 0
        stats = {
            "matched_links_count": len(matched_df),
            "unique_tenders_matched": unique_tenders_matched,
        }

        logger.info(
            "Linkage stats: %d links established across %d unique tenders",
            stats["matched_links_count"],
            stats["unique_tenders_matched"],
        )

        # Create quick lookup: award_reference -> (tender_id, match_type, match_score)
        match_lookup = {}
        for _, m in matched_df.iterrows():
            ref = str(m["award_reference"]).strip()
            match_lookup[ref] = (m["tender_id"], m["match_tier"], m["match_score"])

        # Check existing vendors in DB
        existing_vendors = db.query(Vendor.normalized_name, Vendor.vendor_id).all()
        vendor_id_map: Dict[str, Any] = {row[0]: row[1] for row in existing_vendors}

        vendors_created = 0
        awards_created = 0

        # Step 1: Ingest unique vendors
        unique_suppliers = india_awards.drop_duplicates(subset=["Supplier"]).copy()
        new_vendors = []

        for _, row in unique_suppliers.iterrows():
            raw_supplier = str(row["Supplier"]).strip() if pd.notna(row["Supplier"]) else ""
            if not raw_supplier:
                continue

            norm_name = normalize_vendor_name(raw_supplier)
            if not norm_name or norm_name in vendor_id_map:
                continue

            raw_country = row.get("Supplier Country / Economy")
            raw_code = row.get("Supplier Country / Economy Code")
            raw_ext_id = row.get("Supplier ID")

            v_id = uuid4()
            v_obj = Vendor(
                vendor_id=v_id,
                raw_name=raw_supplier,
                normalized_name=norm_name,
                match_confidence=1.0,
                country=str(raw_country).strip() if pd.notna(raw_country) and str(raw_country).strip() else "India",
                country_code=str(raw_code).strip()[:10] if pd.notna(raw_code) and str(raw_code).strip() else "IN",
                external_supplier_id=str(raw_ext_id).strip() if pd.notna(raw_ext_id) and str(raw_ext_id).strip() else None,
                source="world_bank",
            )
            new_vendors.append(v_obj)
            vendor_id_map[norm_name] = v_id
            vendors_created += 1

            if len(new_vendors) >= batch_size:
                db.bulk_save_objects(new_vendors)
                db.commit()
                new_vendors = []

        if new_vendors:
            db.bulk_save_objects(new_vendors)
            db.commit()

        logger.info(
            "Vendors ingested: %d new vendors registered (total indexed: %d)", vendors_created, len(vendor_id_map)
        )

        # Step 2: Ingest awards
        existing_award_refs = set(
            r[0] for r in db.query(Award.award_reference).filter(Award.award_reference.isnot(None)).all()
        )
        valid_tender_ids = {str(r[0]) for r in db.query(Tender.tender_id).all()}

        new_awards = []

        for _, row in india_awards.iterrows():
            ref = str(row.get("Borrower Contract Reference Number", "")).strip()
            if not ref or ref == "nan" or ref in existing_award_refs:
                continue

            raw_supplier = str(row.get("Supplier", "")).strip() if pd.notna(row.get("Supplier")) else ""
            if not raw_supplier:
                continue
            norm_name = normalize_vendor_name(raw_supplier)
            vendor_id = vendor_id_map.get(norm_name)
            if not vendor_id:
                continue

            # Amount conversion (keep None when absent instead of fabricating 0)
            raw_amt = row.get("Supplier Contract Amount (USD)")
            try:
                amt = float(raw_amt) if pd.notna(raw_amt) else None
            except (ValueError, TypeError):
                amt = None
            if amt is None:
                continue

            # Signing date parsing
            raw_date = row.get("Contract Signing Date")
            award_date = None
            if pd.notna(raw_date):
                try:
                    award_date = pd.to_datetime(raw_date).date()
                except Exception:
                    award_date = None

            # Historical RBI reference rate by signing year
            usd_rate = get_usd_to_inr_rate(award_date or raw_date)
            amt_inr = round(amt * usd_rate, 2)

            # Check match against tender
            tender_id, match_type, match_score = match_lookup.get(ref, (None, "unmatched", 0.0))
            if tender_id is not None and str(tender_id) not in valid_tender_ids:
                tender_id = None
                match_type = "unmatched"
                match_score = 0.0

            award_obj = Award(
                award_id=uuid4(),
                tender_id=tender_id,
                vendor_id=vendor_id,
                award_reference=ref[:255],
                contract_description=(
                    str(row.get("Contract Description", ""))[:2000]
                    if pd.notna(row.get("Contract Description"))
                    else None
                ),
                award_date=award_date,
                award_amount=amt,
                currency="USD",
                award_amount_inr=amt_inr,
                match_type=match_type,
                match_score=match_score,
                source="world_bank",
                raw_data={
                    "project_id": str(row.get("Project ID", "")) if pd.notna(row.get("Project ID")) else None,
                    "project_name": str(row.get("Project Name", "")) if pd.notna(row.get("Project Name")) else None,
                    "wb_contract_number": str(row.get("WB Contract Number", ""))
                    if pd.notna(row.get("WB Contract Number"))
                    else None,
                    "procurement_method": str(row.get("Procurement Method", ""))
                    if pd.notna(row.get("Procurement Method"))
                    else None,
                    "procurement_category": str(row.get("Procurement Category", ""))
                    if pd.notna(row.get("Procurement Category"))
                    else None,
                },
            )
            new_awards.append(award_obj)
            existing_award_refs.add(ref)
            awards_created += 1

            if len(new_awards) >= batch_size:
                db.bulk_save_objects(new_awards)
                db.commit()
                new_awards = []

        if new_awards:
            db.bulk_save_objects(new_awards)
            db.commit()

        logger.info("Awards ingested: %d awards successfully saved to database.", awards_created)

        return {
            "vendors_created": vendors_created,
            "awards_created": awards_created,
            "matched_links_count": stats["matched_links_count"],
            "unique_tenders_matched": stats["unique_tenders_matched"],
        }

    finally:
        if owns_session:
            db.close()


if __name__ == "__main__":
    result = load_worldbank_awards_and_vendors()
    print("\n--- INGESTION SUMMARY ---")
    for k, v in result.items():
        print(f"  {k}: {v}")
