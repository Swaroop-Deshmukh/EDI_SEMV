#!/usr/bin/env python3
"""
download_raw_data.py
--------------------
Utility to acquire, verify, and unpack raw procurement datasets used by
the AI Public Procurement Auditor pipeline.

Sources covered:
1. Assam State Public Procurement (OCDS) Tenders dataset (34,232 notices)
2. World Bank Investment Project Financing (IPF) Contract Awards (since FY2020)

Usage:
    python scripts/download_raw_data.py --source worldbank
    python scripts/download_raw_data.py --source ted --url <archive_or_csv_url>
    python scripts/download_raw_data.py --source ted --archive <path_to_archive.zip>
    python scripts/download_raw_data.py --verify
"""

import argparse
import hashlib
import logging
import os
import shutil
import sys
import urllib.request
import zipfile
import tarfile
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("download_raw_data")

REPO_ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = REPO_ROOT / "data" / "raw"
TED_DIR = RAW_DIR / "ted"
WORLDBANK_DIR = RAW_DIR / "worldbank"

# Expected files and profiles
EXPECTED_TED_FILES = {
    "main.csv": {"rows": 34232, "approx_mb": 13.8},
    "tender_milestones.csv": {"rows": 34232, "approx_mb": 4.6},
    "tender_participationFee.csv": {"rows": 34232, "approx_mb": 1.7},
    "tender_documents.csv": {"rows": 34232, "approx_mb": 1.4},
}

WORLDBANK_API_ENDPOINT = "https://finances.worldbank.org/api/views/785c-yv34/rows.csv?accessType=DOWNLOAD"


def compute_sha256(filepath: Path) -> str:
    """Compute SHA-256 hash of a file."""
    hasher = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def count_csv_rows(filepath: Path) -> int:
    """Count rows in a CSV excluding header line."""
    with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
        total = sum(1 for _ in f)
    return max(0, total - 1)


def download_file(url: str, dest_path: Path) -> None:
    """Download a file with progress logging."""
    logger.info("Downloading %s to %s", url, dest_path)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    
    # Custom User-Agent to avoid bot blocking on open data portals
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "AIPublicProcurementAuditor/1.0 (Research/Auditing)"}
    )
    with urllib.request.urlopen(req) as response, open(dest_path, "wb") as out_file:
        shutil.copyfileobj(response, out_file)
    logger.info("Saved %s (%.2f MB)", dest_path.name, dest_path.stat().st_size / (1024 * 1024))


def extract_archive(archive_path: Path, target_dir: Path) -> None:
    """Extract zip or tar archive into target directory."""
    logger.info("Extracting %s to %s", archive_path, target_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    
    if zipfile.is_zipfile(archive_path):
        with zipfile.ZipFile(archive_path, "r") as z:
            z.extractall(target_dir)
    elif tarfile.is_tarfile(archive_path):
        with tarfile.open(archive_path, "r:*") as t:
            t.extractall(target_dir)
    else:
        raise ValueError(f"Unsupported archive format: {archive_path}")
    logger.info("Archive extracted successfully.")


def verify_raw_data() -> bool:
    """Verify presence and row counts of raw datasets."""
    all_ok = True
    logger.info("Verifying raw datasets in %s...", RAW_DIR)

    if not TED_DIR.exists():
        logger.warning("TED raw directory not found: %s", TED_DIR)
        all_ok = False
    else:
        for filename, meta in EXPECTED_TED_FILES.items():
            fpath = TED_DIR / filename
            if not fpath.exists():
                logger.warning("Missing TED file: %s", fpath)
                all_ok = False
            else:
                rows = count_csv_rows(fpath)
                sha = compute_sha256(fpath)
                size_mb = fpath.stat().st_size / (1024 * 1024)
                if rows == meta["rows"]:
                    logger.info("  [OK] %s: %d records, %.2f MB, SHA256: %s", filename, rows, size_mb, sha[:12])
                else:
                    logger.warning("  [MISMATCH] %s: expected %d rows, found %d rows", filename, meta["rows"], rows)
                    all_ok = False

    return all_ok


def download_worldbank(dest_dir: Path) -> None:
    """Download World Bank IPF contract awards dataset."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    target_csv = dest_dir / "contract_awards_in_investment_project_financing_since_fy_2020.csv"
    try:
        download_file(WORLDBANK_API_ENDPOINT, target_csv)
        rows = count_csv_rows(target_csv)
        logger.info("World Bank dataset downloaded: %d rows", rows)
    except Exception as exc:
        logger.error("Failed to download World Bank contract awards: %s", exc)
        logger.info("See DATA_SOURCES.md for manual export instructions.")


def download_ted(url: str | None, archive_path: str | None, dest_dir: Path) -> None:
    """Obtain TED raw files from URL, archive, or environment variable."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    
    if archive_path:
        arch = Path(archive_path)
        if not arch.exists():
            logger.error("Specified archive does not exist: %s", arch)
            sys.exit(1)
        extract_archive(arch, dest_dir)
        verify_raw_data()
        return

    url = url or os.environ.get("TED_RAW_DATA_URL")
    if url:
        temp_archive = dest_dir / "ted_raw_temp.zip"
        download_file(url, temp_archive)
        extract_archive(temp_archive, dest_dir)
        temp_archive.unlink(missing_ok=True)
        verify_raw_data()
        return

    logger.warning("No URL or archive provided for Assam TED OCDS dataset.")
    logger.info("Please refer to DATA_SOURCES.md for exact step-by-step acquisition and directory layout.")


def main():
    parser = argparse.ArgumentParser(description="Raw data acquisition and verification utility.")
    parser.add_argument("--source", choices=["all", "ted", "worldbank"], default=None,
                        help="Data source to download.")
    parser.add_argument("--url", help="Custom download URL for raw dataset archive.")
    parser.add_argument("--archive", help="Path to local zip/tar archive containing raw TED CSVs.")
    parser.add_argument("--dest", default=str(RAW_DIR), help="Destination directory (default: data/raw).")
    parser.add_argument("--verify", action="store_true", help="Verify existing raw files.")

    args = parser.parse_args()
    dest_path = Path(args.dest)

    if args.verify:
        ok = verify_raw_data()
        sys.exit(0 if ok else 1)

    if not args.source:
        parser.print_help()
        sys.exit(0)

    if args.source in ("worldbank", "all"):
        download_worldbank(dest_path / "worldbank")

    if args.source in ("ted", "all"):
        download_ted(args.url, args.archive, dest_path / "ted")


if __name__ == "__main__":
    main()
