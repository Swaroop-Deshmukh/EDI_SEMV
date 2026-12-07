"""
pipeline.py
-----------
Unified command-line orchestrator and entry point for the AI Public Procurement
Auditor pipeline.

Usage:
    python -m src.pipeline run --stage clean
    python -m src.pipeline run --stage features
    python -m src.pipeline run --stage train
    python -m src.pipeline run --stage score
    python -m src.pipeline run --stage evaluate
    python -m src.pipeline run --stage all
    python -m src.pipeline run --stage all --config config/pipeline.yaml
"""

import argparse
import sys
import time
from pathlib import Path

import pandas as pd

from src.config import load_pipeline_config
from src.logger import get_logger

logger = get_logger("pipeline")


def stage_clean(cfg) -> None:
    """Execute raw TED data cleaning, Pandera validation, and table export."""
    logger.info("=" * 70)
    logger.info("STAGE: CLEAN — Ingesting, cleaning, and validating raw datasets")
    logger.info("=" * 70)

    from src.cleaning.clean_ted import (
        build_buyers,
        build_items,
        build_milestones,
        build_tenders,
        clean_numerics,
        ingest_raw,
        join_fee_flag,
        parse_all_dates,
        remove_duplicates,
        rename_columns,
        standardize_categoricals,
        standardize_nulls,
        standardize_text,
        validate_identifiers,
        write_outputs,
        write_report,
    )
    from src.cleaning.validation import validate_all_processed

    # Ingest
    main_df, mils_df, fee_df, _ = ingest_raw()

    # Transformations
    main_df, mils_df, fee_df = rename_columns(main_df, mils_df, fee_df)
    main_df = standardize_nulls(main_df)
    mils_df = standardize_nulls(mils_df)
    fee_df = standardize_nulls(fee_df)

    main_df = remove_duplicates(main_df, "main.csv")
    mils_df = remove_duplicates(mils_df, "tender_milestones.csv")

    main_df = validate_identifiers(main_df)
    main_df = join_fee_flag(main_df, fee_df)
    main_df = parse_all_dates(main_df)
    main_df = clean_numerics(main_df)
    main_df = standardize_categoricals(main_df)
    main_df = standardize_text(main_df)

    # Relational tables
    buyers = build_buyers(main_df)
    tenders = build_tenders(main_df, buyers)
    items = build_items(main_df, tenders)
    milestones = build_milestones(mils_df, tenders)

    # Pandera validation
    validate_all_processed(buyers, tenders, items, milestones, fail_loudly=True)

    # Write
    write_outputs(buyers, tenders, items, milestones)
    write_report()
    logger.info("Clean stage completed successfully.")


def stage_features(cfg) -> pd.DataFrame:
    """Extract full forensic feature matrix from processed tables."""
    logger.info("=" * 70)
    logger.info("STAGE: FEATURES — Engineering forensic and anomaly features")
    logger.info("=" * 70)

    from src.features.build_features import extract_all_features

    tenders_path = cfg.paths.processed_dir / "tenders.csv"
    if not tenders_path.exists():
        raise FileNotFoundError(f"Processed tenders file not found at {tenders_path}")

    tenders_df = pd.read_csv(tenders_path, low_memory=False)
    features_df = extract_all_features(tenders_df, features_cfg=cfg.features)

    # Save intermediate features
    out_features = cfg.paths.processed_dir / "features.csv"
    features_df.to_csv(out_features, index=False)
    logger.info("Features matrix saved to %s (%d rows x %d cols)", out_features, len(features_df), features_df.shape[1])
    return features_df


def stage_train(cfg) -> None:
    """Train unsupervised Isolation Forest on engineered features."""
    logger.info("=" * 70)
    logger.info("STAGE: TRAIN — Training Isolation Forest anomaly detector")
    logger.info("=" * 70)

    from src.ml.train_models import train_isolation_forest

    features_path = cfg.paths.processed_dir / "features.csv"
    if not features_path.exists():
        logger.info("features.csv not found; running feature extraction first...")
        features_df = stage_features(cfg)
    else:
        features_df = pd.read_csv(features_path, low_memory=False)

    model_path = str(cfg.paths.models_dir / "isolation_forest.joblib")
    train_isolation_forest(
        features_df,
        model_save_path=model_path,
        model_cfg=cfg.model.isolation_forest,
    )
    logger.info("Train stage completed successfully.")


def stage_score(cfg) -> pd.DataFrame:
    """Compute composite risk scores, batch SHAP drivers, and generate final audit outputs."""
    logger.info("=" * 70)
    logger.info("STAGE: SCORE — Calculating composite risk scores, SHAP drivers, and audit explanations")
    logger.info("=" * 70)

    from src.ml.run_ml_pipeline import run_pipeline

    return run_pipeline(cfg=cfg)


def stage_evaluate(cfg) -> dict:
    """Execute model evaluation battery (seed stability, weight sensitivity, labels, drift)."""
    logger.info("=" * 70)
    logger.info("STAGE: EVALUATE — Running model evaluation and stability checks")
    logger.info("=" * 70)

    from src.ml.evaluate import run_model_evaluation

    tenders_scored_path = cfg.paths.scored_dir / "tenders_scored.csv"
    features_path = cfg.paths.processed_dir / "features.csv"

    if not tenders_scored_path.exists():
        logger.info("tenders_scored.csv not found; running score stage first...")
        scored_df = stage_score(cfg)
    else:
        scored_df = pd.read_csv(tenders_scored_path, low_memory=False)

    if not features_path.exists():
        features_df = stage_features(cfg)
    else:
        features_df = pd.read_csv(features_path, low_memory=False)

    report_path = str(cfg.paths.outputs_dir / "model_evaluation_report.md")
    eval_res = run_model_evaluation(scored_df, features_df, report_out_path=report_path)
    logger.info("Evaluation stage completed successfully.")
    return eval_res


def stage_load_db(cfg, database_url: str = None) -> None:
    """Execute idempotent bulk load into PostgreSQL database and reconcile counts."""
    logger.info("=" * 70)
    logger.info("STAGE: LOAD_DB — Ingesting processed and scored data into PostgreSQL")
    logger.info("=" * 70)
    from src.db.load_postgres import load_all

    load_all(
        database_url=database_url,
        processed_dir=cfg.paths.processed_dir,
        scored_dir=cfg.paths.scored_dir,
        model_version=cfg.scoring.model_version if hasattr(cfg, "scoring") else "1.0.0",
    )
    logger.info("Database loading and reconciliation completed successfully.")


def stage_all(cfg) -> None:
    """Run full pipeline from raw data (or processed tables) to scored output and evaluation."""
    raw_main = cfg.paths.raw_dir / "ted" / "main.csv"
    if raw_main.exists():
        logger.info("Raw TED data detected. Executing stage: clean...")
        stage_clean(cfg)
    else:
        processed_tenders = cfg.paths.processed_dir / "tenders.csv"
        if processed_tenders.exists():
            logger.info(
                "Raw TED files not found in data/raw/ted/; using verified processed tables in %s",
                cfg.paths.processed_dir,
            )
        else:
            raise FileNotFoundError(
                f"Neither raw TED data ({raw_main}) nor processed tenders ({processed_tenders}) were found. "
                "Please refer to DATA_SOURCES.md or run python scripts/download_raw_data.py."
            )

    # Feature extraction -> Model training -> Risk scoring -> Model evaluation
    stage_features(cfg)
    stage_train(cfg)
    stage_score(cfg)
    stage_evaluate(cfg)


def main():
    parser = argparse.ArgumentParser(
        prog="python -m src.pipeline",
        description="Unified runner for the AI Public Procurement Auditor data and ML pipeline.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # 'run' subcommand
    run_parser = subparsers.add_parser("run", help="Run a specific stage or the full pipeline.")
    run_parser.add_argument(
        "--stage",
        required=True,
        choices=["clean", "features", "train", "score", "evaluate", "load_db", "all"],
        help="Pipeline stage to execute.",
    )
    run_parser.add_argument(
        "--config",
        default=None,
        help="Path to YAML configuration file (default: config/pipeline.yaml).",
    )
    run_parser.add_argument(
        "--database-url",
        default=None,
        help="Database URL for load_db stage.",
    )

    args = parser.parse_args()

    cfg = load_pipeline_config(args.config)
    start = time.time()

    if args.command == "run":
        if args.stage == "clean":
            stage_clean(cfg)
        elif args.stage == "features":
            stage_features(cfg)
        elif args.stage == "train":
            stage_train(cfg)
        elif args.stage == "score":
            stage_score(cfg)
        elif args.stage == "evaluate":
            stage_evaluate(cfg)
        elif args.stage == "load_db":
            stage_load_db(cfg, database_url=args.database_url)
        elif args.stage == "all":
            stage_all(cfg)

    logger.info("Completed stage '%s' in %.2f seconds.", args.stage, time.time() - start)


if __name__ == "__main__":
    main()
