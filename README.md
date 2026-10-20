# AI Public Procurement Auditor (EDI_SEMV)

[![Tests](https://img.shields.io/badge/pytest-32%20passed-brightgreen.svg)]()
[![Python](https://img.shields.io/badge/python-3.11%20%7C%203.12%20%7C%203.13-blue.svg)]()
[![Validation](https://img.shields.io/badge/validation-Pandera-purple.svg)]()
[![Framework](https://img.shields.io/badge/Next.js-14.2-black.svg)]()

An anomaly detection, forensic accounting, and audit triage platform for public procurement tenders in India. Analyzes Open Contracting Data Standard (OCDS) notices from Assam state public procurement (FY 2016–17 to 2021–22) totaling **34,232 tenders** and **₹1.02 Trillion** in contract volume.

---

## 1. System Capabilities & Architecture

- **Unsupervised Anomaly Detection:** Multivariate `IsolationForest` (`n_estimators=200`, `contamination=0.05`) with `RobustScaler` preprocessing.
- **Forensic Accounting & Rule Engines:**
  - **Benford's First-Digit Law:** Detection of first-digit distribution anomalies across procurement agencies.
  - **Contract Splitting / Smurfing:** Rolling window clustering detecting multiple tenders issued just below statutory approval thresholds (₹50L, ₹25L, ₹10L, ₹5L).
  - **Timing & Process Irregularities:** Date inversion tracking (`bid_opening < publication`), compressed windows (< 3 days, < 7 days), and weekend publication.
  - **Competition Gating:** Single-bidder and zero-bidder risk indicators gated strictly to post-opening/awarded stages to prevent false alarms on active notices.
- **Data Integrity & Safety Net:** Pandera validation schemas enforcing unique UUIDs, positive values, allowed domain ENUMs, date parsing, and relational foreign keys between tenders, buyers, items, and milestones.
- **Explainable AI (XAI):** Natural language audit rationales and SHAP feature attributions for human-in-the-loop triage.
- **Centralized Configuration:** All statutory thresholds, rolling windows, contamination, and scoring weights defined in `config/pipeline.yaml`.

---

## 2. Directory Structure

```
EDI_SEMV/
├── config/
│   └── pipeline.yaml          # Central configuration (thresholds, weights, bands)
├── data/
│   ├── raw/                   # Raw OCDS CSV/JSONL source data (excluded from Git)
│   ├── processed/             # Cleaned relational tables (buyers, tenders, items, milestones)
│   └── scored/                # Output: scored tenders with risk scores & explanations
├── docs/                      # Consolidated technical documentation & reports
│   ├── index.md               # Master documentation catalog
│   ├── architecture/          # Schema design & dataset relationship maps
│   ├── data/                  # Data profiling, zero-value study, World Bank linkage
│   ├── validation/            # Cleaning reports & schema audits
│   └── ml/                    # ML pipeline audit reports
├── models/                    # Trained model bundles (isolation_forest.joblib)
├── outputs/                   # Runtime audit reports & execution logs
├── scripts/
│   └── download_raw_data.py   # Raw data acquisition and checksum verification utility
├── sql/
│   └── schema.sql             # 9-table PostgreSQL relational DDL
├── src/
│   ├── config.py              # Strongly-typed configuration loader & validator
│   ├── logger.py              # Structured logging utility
│   ├── pipeline.py            # Unified pipeline entry point (clean/features/train/score/all)
│   ├── cleaning/              # Ingestion, deduplication, Pandera validation
│   ├── features/              # Feature engineering (timing, Benford, splitting)
│   └── ml/                    # Isolation Forest, risk scorer, SHAP explainability
├── tests/                     # 32 automated pytest unit tests
├── DATA_SOURCES.md            # Raw dataset sources, acquisition, and checksums
├── PHASE_1_REPORT.md          # Phase 1 verification report (data bug resolution)
├── PHASE_2_REPORT.md          # Phase 2 verification report (reproducible validated data)
├── requirements.txt           # Pinned Python dependencies
└── frontend/                  # Next.js 14 frontend dashboard
```

---

## 3. Quick Start & Local Setup

### 3.1 Prerequisites
- **Python:** `>= 3.11` (Tested on Python 3.13)
- **Node.js:** `>= 18.0.0` (Recommended: Node 20 LTS)
- **Git**

### 3.2 Python Environment Setup
1. Clone the repository and navigate to the project root:
   ```bash
   git clone <repo-url>
   cd EDI_SEMV
   ```
2. Create and activate a Python virtual environment:
   ```bash
   # Windows (PowerShell)
   python -m venv venv
   .\venv\Scripts\Activate.ps1

   # Linux / macOS
   python3 -m venv venv
   source venv/bin/activate
   ```
3. Install pinned dependencies:
   ```bash
   pip install -r requirements.txt
   ```

### 3.3 Running Automated Tests
Run the 32-test pytest verification suite covering Pandera validation, configuration schemas, Benford's Law, contract splitting, date windows, and composite risk scoring:
```bash
pytest -v
```

---

## 4. Pipeline Execution

The system provides a unified entry point via `python -m src.pipeline run --stage <stage>`.

### 4.1 Run Complete Pipeline End-to-End
```bash
python -m src.pipeline run --stage all
```
Executes feature extraction, model training, risk scoring, and report generation in ~12 seconds.

### 4.2 Run Individual Stages
```bash
# 1. Clean & validate raw data with Pandera (requires data/raw/ted/*.csv)
python -m src.pipeline run --stage clean

# 2. Extract forensic feature matrix
python -m src.pipeline run --stage features

# 3. Train Isolation Forest model
python -m src.pipeline run --stage train

# 4. Compute composite risk scores & audit explanations
python -m src.pipeline run --stage score
```

### 4.3 Custom Configuration
You can supply an alternative configuration file:
```bash
python -m src.pipeline run --stage all --config config/pipeline.yaml
```

---

## 5. Raw Data Acquisition

Refer to [DATA_SOURCES.md](DATA_SOURCES.md) for complete details on raw dataset provenance, schema descriptors, row counts, and checksums.

```bash
# Verify presence and row counts of raw datasets
python scripts/download_raw_data.py --verify

# Download latest World Bank IPF Contract Awards
python scripts/download_raw_data.py --source worldbank

# Unpack local TED raw archive
python scripts/download_raw_data.py --source ted --archive /path/to/archive.zip
```

---

## 6. Running the Frontend Dashboard

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Launch the development server:
   ```bash
   npm run dev
   ```
4. Open your browser:
   - **Public Landing Portal:** `http://localhost:3000`
   - **Auditor Login:** `http://localhost:3000/login`
   - **Auditor Dashboard:** `http://localhost:3000/overview`
   - **Triage Queue:** `http://localhost:3000/investigations/queue`
   - **Entity Network Explorer:** `http://localhost:3000/network`