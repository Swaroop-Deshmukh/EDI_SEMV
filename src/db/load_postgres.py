"""
load_postgres.py
----------------
Idempotent bulk loader for the AI Public Procurement Auditor PostgreSQL database.
Loads processed entity tables (buyers, tenders, items, tender_milestones) and
model evaluation outputs (tender_scores, score_drivers).

Features:
- Idempotent batched upserts via PostgreSQL ON CONFLICT DO UPDATE.
- Automatic row-count reconciliation against source CSV datasets.
- Graceful null/NaN handling and type conversion.
- Support for environment variable DATABASE_URL and CLI options.
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import psycopg2
from psycopg2.extras import execute_values

from src.logger import get_logger

logger = get_logger("db_loader")

DEFAULT_DB_URL = "postgresql://postgres:postgres@localhost:5432/procurement_db"


def get_database_url(explicit_url: Optional[str] = None) -> str:
    """Resolve database URL from argument, environment, or default."""
    url = explicit_url or os.getenv("DATABASE_URL") or DEFAULT_DB_URL
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


def clean_row_values(records: List[Tuple[Any, ...]]) -> List[Tuple[Any, ...]]:
    """Convert float NaNs and numpy types to Python None/native types."""
    cleaned = []
    for row in records:
        cleaned_row = []
        for val in row:
            if val is None or pd.isna(val):
                cleaned_row.append(None)
            elif isinstance(val, (np.floating, float)) and np.isnan(val):
                cleaned_row.append(None)
            elif isinstance(val, (np.integer,)):
                cleaned_row.append(int(val))
            elif isinstance(val, (np.bool_,)):
                cleaned_row.append(bool(val))
            else:
                cleaned_row.append(val)
        cleaned.append(tuple(cleaned_row))
    return cleaned


def load_buyers(conn, buyers_df: pd.DataFrame, batch_size: int = 5000) -> int:
    """Idempotently load buyers into PostgreSQL."""
    logger.info("Loading buyers (%d rows)...", len(buyers_df))
    records = []
    for _, row in buyers_df.iterrows():
        records.append(
            (
                str(row["buyer_id"]),
                str(row["buyer_name"]),
                row["department_code"] if pd.notnull(row["department_code"]) else None,
                row.get("country", "India") if pd.notnull(row.get("country")) else "India",
            )
        )

    records = clean_row_values(records)
    query = """
    INSERT INTO buyers (buyer_id, buyer_name, department_code, country)
    VALUES %s
    ON CONFLICT (buyer_id) DO UPDATE SET
        buyer_name = EXCLUDED.buyer_name,
        department_code = EXCLUDED.department_code,
        country = EXCLUDED.country;
    """

    with conn.cursor() as cur:
        execute_values(cur, query, records, page_size=batch_size)
    conn.commit()
    return len(records)


def load_tenders(
    conn, tenders_df: pd.DataFrame, items_df: Optional[pd.DataFrame] = None, batch_size: int = 5000
) -> int:
    """Idempotently load tenders into PostgreSQL."""
    logger.info("Loading tenders (%d rows)...", len(tenders_df))

    # Build description mapping from items if provided (one line item per tender)
    desc_map: Dict[str, str] = {}
    if items_df is not None and not items_df.empty:
        for _, i_row in items_df.iterrows():
            t_id = str(i_row["tender_id"])
            if t_id not in desc_map and pd.notnull(i_row["description"]):
                desc_map[t_id] = str(i_row["description"])

    records = []
    for _, row in tenders_df.iterrows():
        t_id = str(row["tender_id"])
        description = desc_map.get(t_id, row.get("description", None))
        if pd.isna(description):
            description = None

        est_val = float(row["estimated_value"]) if pd.notnull(row["estimated_value"]) else None
        num_tend = int(row["number_of_tenderers"]) if pd.notnull(row["number_of_tenderers"]) else None
        duration = int(row["duration_days"]) if pd.notnull(row["duration_days"]) else None

        records.append(
            (
                t_id,
                str(row["ocid"]),
                str(row["ocds_release_id"]),
                str(row["source_tender_id"]),
                str(row["buyer_id"]),
                str(row["title"]) if pd.notnull(row["title"]) else None,
                description,
                str(row["stage"]) if pd.notnull(row["stage"]) else "Unknown",
                str(row["procurement_method"]) if pd.notnull(row["procurement_method"]) else "Unknown",
                str(row["category"]) if pd.notnull(row["category"]) else None,
                str(row["contract_type"]) if pd.notnull(row["contract_type"]) else "Other",
                str(row["fiscal_year"]) if pd.notnull(row["fiscal_year"]) else None,
                str(row["payment_mode"]) if pd.notnull(row["payment_mode"]) else None,
                str(row["external_reference"]) if pd.notnull(row["external_reference"]) else None,
                est_val,
                num_tend,
                duration,
                bool(row["allow_two_stage"]) if pd.notnull(row["allow_two_stage"]) else False,
                bool(row["allow_preferential"]) if pd.notnull(row["allow_preferential"]) else False,
                bool(row["multi_currency"]) if pd.notnull(row["multi_currency"]) else False,
                str(row["date_published"]) if pd.notnull(row["date_published"]) else None,
                str(row["bid_opening_date"]) if pd.notnull(row["bid_opening_date"]) else None,
                str(row["submission_method"]) if pd.notnull(row["submission_method"]) else None,
                str(row["source_file"]) if pd.notnull(row["source_file"]) else None,
            )
        )

    records = clean_row_values(records)
    query = """
    INSERT INTO tenders (
        tender_id, ocid, ocds_release_id, source_tender_id, buyer_id,
        title, description, stage, procurement_method, category,
        contract_type, fiscal_year, payment_mode, external_reference,
        estimated_value, number_of_tenderers, duration_days,
        allow_two_stage, allow_preferential, multi_currency,
        date_published, bid_opening_date, submission_method, source_file
    )
    VALUES %s
    ON CONFLICT (tender_id) DO UPDATE SET
        ocid = EXCLUDED.ocid,
        ocds_release_id = EXCLUDED.ocds_release_id,
        source_tender_id = EXCLUDED.source_tender_id,
        buyer_id = EXCLUDED.buyer_id,
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        stage = EXCLUDED.stage,
        procurement_method = EXCLUDED.procurement_method,
        category = EXCLUDED.category,
        contract_type = EXCLUDED.contract_type,
        fiscal_year = EXCLUDED.fiscal_year,
        payment_mode = EXCLUDED.payment_mode,
        external_reference = EXCLUDED.external_reference,
        estimated_value = EXCLUDED.estimated_value,
        number_of_tenderers = EXCLUDED.number_of_tenderers,
        duration_days = EXCLUDED.duration_days,
        allow_two_stage = EXCLUDED.allow_two_stage,
        allow_preferential = EXCLUDED.allow_preferential,
        multi_currency = EXCLUDED.multi_currency,
        date_published = EXCLUDED.date_published,
        bid_opening_date = EXCLUDED.bid_opening_date,
        submission_method = EXCLUDED.submission_method,
        source_file = EXCLUDED.source_file;
    """

    with conn.cursor() as cur:
        execute_values(cur, query, records, page_size=batch_size)
    conn.commit()
    return len(records)


def load_items(conn, items_df: pd.DataFrame, batch_size: int = 5000) -> int:
    """Idempotently load items into PostgreSQL."""
    logger.info("Loading items (%d rows)...", len(items_df))
    records = []
    for _, row in items_df.iterrows():
        unit_price = float(row["unit_price"]) if pd.notnull(row["unit_price"]) else None
        quantity = float(row["quantity"]) if pd.notnull(row["quantity"]) else None
        records.append(
            (
                str(row["item_id"]),
                str(row["tender_id"]),
                str(row["description"]),
                str(row["category"]) if pd.notnull(row["category"]) else None,
                unit_price,
                quantity,
            )
        )

    records = clean_row_values(records)
    query = """
    INSERT INTO items (item_id, tender_id, description, category, unit_price, quantity)
    VALUES %s
    ON CONFLICT (item_id) DO UPDATE SET
        tender_id = EXCLUDED.tender_id,
        description = EXCLUDED.description,
        category = EXCLUDED.category,
        unit_price = EXCLUDED.unit_price,
        quantity = EXCLUDED.quantity;
    """

    with conn.cursor() as cur:
        execute_values(cur, query, records, page_size=batch_size)
    conn.commit()
    return len(records)


def load_milestones(conn, mils_df: pd.DataFrame, batch_size: int = 5000) -> int:
    """Idempotently load tender milestones into PostgreSQL."""
    logger.info("Loading tender_milestones (%d rows)...", len(mils_df))
    records = []
    for _, row in mils_df.iterrows():
        due_date = str(row["due_date"]) if pd.notnull(row["due_date"]) and str(row["due_date"]).strip() else None
        records.append(
            (
                str(row["milestone_id"]),
                str(row["tender_id"]),
                str(row["code"]) if pd.notnull(row["code"]) else "Other",
                str(row["type"]) if pd.notnull(row["type"]) else "other",
                str(row["title"]) if pd.notnull(row["title"]) else None,
                due_date,
            )
        )

    records = clean_row_values(records)
    query = """
    INSERT INTO tender_milestones (milestone_id, tender_id, code, type, title, due_date)
    VALUES %s
    ON CONFLICT (milestone_id) DO UPDATE SET
        tender_id = EXCLUDED.tender_id,
        code = EXCLUDED.code,
        type = EXCLUDED.type,
        title = EXCLUDED.title,
        due_date = EXCLUDED.due_date;
    """

    with conn.cursor() as cur:
        execute_values(cur, query, records, page_size=batch_size)
    conn.commit()
    return len(records)


def load_scores_and_drivers(
    conn,
    scored_df: pd.DataFrame,
    model_version: str = "1.0.0",
    batch_size: int = 5000,
) -> Tuple[int, int]:
    """Idempotently load tender_scores and score_drivers into PostgreSQL."""
    logger.info("Loading tender_scores and score_drivers (%d scored tenders)...", len(scored_df))

    score_records = []
    driver_records = []

    for _, row in scored_df.iterrows():
        t_id = str(row["tender_id"])
        risk_score = round(float(row["risk_score"]), 2)
        risk_band = str(row["risk_band"])

        ml_comp = (
            round(float(row["score_ml_component"]), 2)
            if "score_ml_component" in row and pd.notnull(row["score_ml_component"])
            else None
        )
        comp_comp = (
            round(float(row["score_competition_component"]), 2)
            if "score_competition_component" in row and pd.notnull(row["score_competition_component"])
            else None
        )
        timing_comp = (
            round(float(row["score_timing_component"]), 2)
            if "score_timing_component" in row and pd.notnull(row["score_timing_component"])
            else None
        )
        forensic_comp = (
            round(float(row["score_forensic_component"]), 2)
            if "score_forensic_component" in row and pd.notnull(row["score_forensic_component"])
            else None
        )

        red_flags = str(row["red_flags"]) if pd.notnull(row.get("red_flags")) else None
        explanation = str(row["audit_explanation"]) if pd.notnull(row.get("audit_explanation")) else None
        shap_raw = row.get("shap_drivers")
        if pd.isna(shap_raw) or not str(shap_raw).strip():
            shap_json = None
        else:
            shap_json = str(shap_raw)

        score_records.append(
            (
                t_id,
                risk_score,
                risk_band,
                model_version,
                ml_comp,
                comp_comp,
                timing_comp,
                forensic_comp,
                red_flags,
                explanation,
                shap_json,
            )
        )

        # Parse drivers (up to rank 3)
        # First check JSON drivers for rich feature names
        parsed_drivers = []
        if shap_json:
            try:
                parsed_drivers = json.loads(shap_json)
            except Exception:
                parsed_drivers = []

        for rank in range(1, 4):
            feat_col = f"shap_driver_{rank}_feature"
            mag_col = f"shap_driver_{rank}_magnitude"
            dir_col = f"shap_driver_{rank}_direction"

            if feat_col in row and pd.notnull(row[feat_col]) and str(row[feat_col]).strip():
                feature_name = str(row[feat_col])
                magnitude = round(float(row[mag_col]), 4) if pd.notnull(row.get(mag_col)) else 0.0
                direction = str(row[dir_col]) if pd.notnull(row.get(dir_col)) else "increases_anomaly_risk"

                # Human-friendly feature title from JSON if available
                display_name = feature_name
                if len(parsed_drivers) >= rank and "feature_name" in parsed_drivers[rank - 1]:
                    display_name = parsed_drivers[rank - 1]["feature_name"]

                driver_records.append(
                    (
                        t_id,
                        feature_name,
                        direction,
                        magnitude,
                        rank,
                        display_name,
                    )
                )

    # Insert tender_scores
    score_records = clean_row_values(score_records)
    score_query = """
    INSERT INTO tender_scores (
        tender_id, risk_score, risk_band, model_version,
        score_ml_component, score_competition_component, score_timing_component, score_forensic_component,
        red_flags, audit_explanation, shap_drivers_raw
    )
    VALUES %s
    ON CONFLICT (tender_id, model_version) DO UPDATE SET
        risk_score = EXCLUDED.risk_score,
        risk_band = EXCLUDED.risk_band,
        score_ml_component = EXCLUDED.score_ml_component,
        score_competition_component = EXCLUDED.score_competition_component,
        score_timing_component = EXCLUDED.score_timing_component,
        score_forensic_component = EXCLUDED.score_forensic_component,
        red_flags = EXCLUDED.red_flags,
        audit_explanation = EXCLUDED.audit_explanation,
        shap_drivers_raw = EXCLUDED.shap_drivers_raw;
    """

    with conn.cursor() as cur:
        execute_values(cur, score_query, score_records, page_size=batch_size)
    conn.commit()

    # Insert score_drivers
    driver_records = clean_row_values(driver_records)
    driver_query = """
    INSERT INTO score_drivers (
        tender_id, feature, direction, magnitude, rank, feature_name
    )
    VALUES %s
    ON CONFLICT (tender_id, rank) DO UPDATE SET
        feature = EXCLUDED.feature,
        direction = EXCLUDED.direction,
        magnitude = EXCLUDED.magnitude,
        feature_name = EXCLUDED.feature_name;
    """

    with conn.cursor() as cur:
        execute_values(cur, driver_query, driver_records, page_size=batch_size)
    conn.commit()

    return len(score_records), len(driver_records)


def reconcile_row_counts(
    conn,
    expected_counts: Dict[str, int],
) -> List[Dict[str, Any]]:
    """Query the database table counts and reconcile against expected CSV counts."""
    logger.info("Reconciling database row counts against CSV sources...")
    reconciliation = []

    with conn.cursor() as cur:
        for table_name, expected_count in expected_counts.items():
            cur.execute(f"SELECT count(*) FROM {table_name};")
            db_count = cur.fetchone()[0]
            matched = db_count == expected_count
            reconciliation.append(
                {
                    "table_name": table_name,
                    "csv_rows": expected_count,
                    "db_rows": db_count,
                    "status": "MATCH" if matched else "MISMATCH",
                    "difference": db_count - expected_count,
                }
            )

    return reconciliation


def print_reconciliation_report(reconciliation: List[Dict[str, Any]]) -> bool:
    """Format and display reconciliation report. Returns True if all matched."""
    all_matched = True
    header = f"{'Table Name':<22} | {'CSV Rows':<12} | {'DB Rows':<12} | {'Difference':<12} | {'Status':<10}"
    separator = "-" * len(header)
    logger.info("=" * len(header))
    logger.info("ROW COUNT RECONCILIATION REPORT")
    logger.info(separator)
    logger.info(header)
    logger.info(separator)

    for item in reconciliation:
        if item["status"] != "MATCH":
            all_matched = False
        logger.info(
            f"{item['table_name']:<22} | {item['csv_rows']:<12,d} | {item['db_rows']:<12,d} | {item['difference']:<12,d} | {item['status']:<10}"
        )
    logger.info(separator)
    return all_matched


def load_all(
    database_url: Optional[str] = None,
    processed_dir: Path = Path("data/processed"),
    scored_dir: Path = Path("data/scored"),
    batch_size: int = 5000,
    model_version: str = "1.0.0",
) -> List[Dict[str, Any]]:
    """Main loading function: reads CSVs, executes idempotent loads, reconciles counts."""
    url = get_database_url(database_url)
    start_time = time.time()
    logger.info("Connecting to PostgreSQL at: %s", url.split("@")[-1] if "@" in url else url)

    conn = psycopg2.connect(url)

    try:
        # 1. Load CSVs
        buyers_file = processed_dir / "buyers.csv"
        tenders_file = processed_dir / "tenders.csv"
        items_file = processed_dir / "items.csv"
        mils_file = processed_dir / "tender_milestones.csv"
        scored_file = scored_dir / "tenders_scored.csv"

        buyers_df = pd.read_csv(buyers_file)
        tenders_df = pd.read_csv(tenders_file)
        items_df = pd.read_csv(items_file)
        mils_df = pd.read_csv(mils_file)
        scored_df = pd.read_csv(scored_file)

        # 2. Ingest into DB
        load_buyers(conn, buyers_df, batch_size=batch_size)
        load_tenders(conn, tenders_df, items_df=items_df, batch_size=batch_size)
        load_items(conn, items_df, batch_size=batch_size)
        load_milestones(conn, mils_df, batch_size=batch_size)
        scores_count, drivers_count = load_scores_and_drivers(
            conn, scored_df, model_version=model_version, batch_size=batch_size
        )

        # 3. Row count reconciliation
        expected_counts = {
            "buyers": len(buyers_df),
            "tenders": len(tenders_df),
            "items": len(items_df),
            "tender_milestones": len(mils_df),
            "tender_scores": len(scored_df),
            "score_drivers": drivers_count,
        }

        reconciliation = reconcile_row_counts(conn, expected_counts)
        all_matched = print_reconciliation_report(reconciliation)

        elapsed = time.time() - start_time
        logger.info("Bulk load completed in %.2f seconds.", elapsed)

        if not all_matched:
            raise RuntimeError("Database row count reconciliation failed! Some counts do not match CSV sources.")

        return reconciliation

    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description="Bulk load processed procurement data into PostgreSQL.")
    parser.add_argument("--database-url", type=str, default=None, help="PostgreSQL connection URL.")
    parser.add_argument("--batch-size", type=int, default=5000, help="Batch size for upsert queries.")
    parser.add_argument("--model-version", type=str, default="1.0.0", help="Model version tag for tender_scores.")
    parser.add_argument(
        "--skip-awards",
        action="store_true",
        help="Skip ingesting World Bank vendors and contract awards.",
    )
    args = parser.parse_args()

    try:
        load_all(
            database_url=args.database_url,
            batch_size=args.batch_size,
            model_version=args.model_version,
        )
        if not args.skip_awards:
            from src.db.load_awards_and_vendors import load_worldbank_awards_and_vendors

            awards_summary = load_worldbank_awards_and_vendors()
            logger.info("Vendors & awards ingestion summary: %s", awards_summary)
        sys.exit(0)
    except Exception as exc:
        logger.error("Failed to load PostgreSQL database: %s", exc, exc_info=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
