# Data Sources and Acquisition Guide

This document describes all raw data sources utilized by the **AI Public Procurement Auditor (`EDI_SEMV`)** system, including acquisition steps, schemas, row counts, and integrity checksums.

---

## 1. Overview of Raw Datasets

The system analyzes public procurement tenders and contracts from two primary administrative sources:

| Dataset Identifier | Originating Entity | Format | Scope | Expected Records | Role in System |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Assam TED OCDS Tenders** | Assam State e-Procurement Portal (`assamtenders.gov.in`) via Open Contracting Data Standard (OCDS) | CSV (4 tables) / JSONL | Assam state public tenders (FY 2016–17 to 2021–22) | **34,232 notices** | Primary corpus for anomaly detection, bid window analysis, Benford's Law, and contract splitting |
| **World Bank IPF Contract Awards** | World Bank Finances Open Data Portal | CSV / Socrata API | Global World Bank Investment Project Financing awards (FY 2020+) | **~291,000 global** (~1,220 Assam-related) | Cross-dataset linkage, external reference matching, and international anti-fraud benchmark |

---

## 2. Dataset 1: Assam Public Procurement Tenders (OCDS)

### 2.1 Origin & Provenance
- **Portal:** Assam State e-Procurement System ([assamtenders.gov.in](https://assamtenders.gov.in))
- **Standard:** Open Contracting Data Standard (OCDS) 1.1 format
- **Snapshot Compilation Date:** `2022-09-29`
- **Prefix:** `ocds-kjhdrl`
- **Volume:** 34,232 compiled tender notices totaling ₹1.02 Trillion in estimated procurement value.

### 2.2 Expected Raw File Structure

When unpacked into `data/raw/ted/`, the raw dataset consists of four 1:1 positional CSV tables (flattened from nested OCDS releases):

```
data/raw/
└── ted/
    ├── main.csv                     # 34,232 rows, 26 columns (~13.8 MB)
    ├── tender_milestones.csv        # 34,232 rows, 9 columns (~4.6 MB)
    ├── tender_participationFee.csv  # 34,232 rows, 3 columns (~1.7 MB)
    └── tender_documents.csv         # 34,232 rows, 3 columns (~1.4 MB)
```

#### Detailed Column Specifications:

1. **`data/raw/ted/main.csv` (26 columns, 34,232 rows):**
   - Key Identifiers: `_link` (join key `id-0.N`), `id` (release ID `ocds-kjhdrl-<tender_id>-<date>`), `ocid` (`ocds-kjhdrl-<tender_id>`), `tender_id` (`YYYY_DEPT_N_N`), `buyer_name`.
   - Procedural Metadata: `tender_stage`, `tender_procurementMethod`, `tender_mainProcurementCategory`, `tender_contractType`, `tender_numberOfTenderers`, `tender_allowTwoStageTender`, `tender_allowPreferentialBidder`.
   - Financial & Dates: `tender_value_amount` (INR), `tender_datePublished`, `tender_bidOpening_date`, `tender_tenderPeriod_durationInDays`, `tender_externalReference`, `fiscal_year`.

2. **`data/raw/ted/tender_milestones.csv` (9 columns, 34,232 rows):**
   - Columns: `_link`, `_link_main` (FK to `main._link`), `code`, `type`, `title`, `type.1`, `dueDate`, `title.1`, `dueDate.1`.
   - Notes: Flattened pair of milestone slots per tender. Cleaned by `clean_ted.py` into distinct rows in `tender_milestones.csv` (68,464 output rows).

3. **`data/raw/ted/tender_participationFee.csv` (3 columns, 34,232 rows):**
   - Columns: `_link`, `_link_main`, `multiCurrencyAllowed` (Yes/No).

4. **`data/raw/ted/tender_documents.csv` (3 columns, 34,232 rows):**
   - Columns: `_link`, `_link_main`, `id` ("NA"). Used solely to flag presence of tender specification attachments.

### 2.3 Alternative Raw Format (`data/raw/worldbank/full.jsonl`)
- Contains the exact same 34,232 tenders in native nested OCDS JSON Lines format (39.67 MB, 34,232 lines).
- 100% identical `ocid` match to `main.csv`.

### 2.4 Acquisition Steps
Because raw government procurement exports are large, they are excluded from Git via `.gitignore` (`data/raw/**/*.csv`). To acquire and unpack:
1. Obtain the compressed archive `ted_raw_data.zip` from your organization's secure data store or research data mirror.
2. Unpack into `data/raw/ted/`:
   ```bash
   python scripts/download_raw_data.py --source ted --archive /path/to/ted_raw_data.zip
   ```
3. Alternatively, if hosted at a secure internal HTTP endpoint:
   ```bash
   python scripts/download_raw_data.py --source ted --url https://internal.storage/ted_raw_data.zip
   ```

---

## 3. Dataset 2: World Bank IPF Contract Awards

### 3.1 Origin & Provenance
- **Portal:** World Bank Finances ([finances.worldbank.org](https://finances.worldbank.org))
- **Catalog Entry:** [Contract Awards in Investment Project Financing (Since FY 2020)](https://financesone.worldbank.org/contract-awards-in-investment-project-financing-(since-fy-2020)/DS00030)
- **Dataset ID:** `785c-yv34`
- **Volume:** ~291,000 global records (FY 2020 through present), including ~1,220 Assam state project awards (ARIAS, AIWT, AIRBMP, ASPIRe).

### 3.2 Automated Download
You can download the latest snapshot directly using the provided script:
```bash
python scripts/download_raw_data.py --source worldbank
```
The file will be saved to:
`data/raw/worldbank/contract_awards_in_investment_project_financing_since_fy_2020.csv`

### 3.3 Manual Export Steps
1. Navigate to: `https://finances.worldbank.org/Procurement/Contract-Awards-in-Investment-Project-Financing/785c-yv34`
2. Click **Export** in the upper right corner.
3. Select **CSV** (ensure CSV is selected, NOT "Metadata JSON").
4. Move the downloaded file into `data/raw/worldbank/`.

---

## 4. Processed Dataset Verification & Checksums

The cleaned, standardized tables produced by `clean_ted.py` are version-controlled in the repository under `data/processed/`. Anyone cloning the repository has these verified tables available immediately.

### Canonical Checksums & Row Counts:

| Target File | Total Records | Header Lines | File Size (Bytes) | SHA-256 Checksum |
| :--- | :---: | :---: | :---: | :--- |
| `data/processed/buyers.csv` | 101 | 1 | 8,741 | `8290fde1398a47ca7adb048f67056325b6a3999981095c0497a585622c6ee4eb` |
| `data/processed/tenders.csv` | 34,232 | 1 | 14,196,034 | `b9af1a45b0ba977f8ee38c43f32cb59b511b8cb7c3e16bdfd63b6616fbe476c3` |
| `data/processed/items.csv` | 34,232 | 1 | 3,435,103 | `c932897ccd75b931ab941566d318bcb1693c7606e9577097b442bd63b79859b9` |
| `data/processed/tender_milestones.csv` | 68,464 | 1 | 8,421,121 | `55de26747d7f5d79e0c63e5b4bc7e47e2a0e505f2f08e5dba42d28e3ff20bfe9` |
| `data/scored/tenders_scored.csv` | 34,232 | 1 | 29,595,249 | `a6b2ba7cc73d8090f2eefcd1d66323bfe5976bb551cec852ba1ecf03bab5d31b` |

---

## 5. End-to-End Dataset Reconstruction Workflow

To rebuild the entire data and scoring pipeline from raw files:

```bash
# 1. Verify or acquire raw data files
python scripts/download_raw_data.py --verify

# 2. Run clean stage (ingests data/raw/ted/*.csv, applies Pandera validation, writes data/processed/*.csv)
python -m src.pipeline run --stage clean

# 3. Rebuild feature engineering matrix
python -m src.pipeline run --stage features

# 4. Train anomaly detection models (Isolation Forest)
python -m src.pipeline run --stage train

# 5. Calculate composite risk scores
python -m src.pipeline run --stage score

# Or run the complete automated pipeline in one command:
python -m src.pipeline run --stage all
```
