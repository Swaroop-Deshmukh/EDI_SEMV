# AI Public Procurement Auditor (EDI_SEMV)

An automated anomaly detection, forensic analytics, and audit vigilance system designed for Indian public procurement under the Central Vigilance Commission (CVC) guidelines and General Financial Rules (GFR 2017).

---

## 1. Project Overview

The AI Public Procurement Auditor analyzes open contracting and tender notice data to identify procedural non-compliance, unusual bidding timelines, potential contract splitting, and uncompetitive participation patterns.

### Core Capabilities
- **Unsupervised Anomaly Detection:** Isolation Forest algorithm (`scikit-learn`) evaluating multidimensional outlier distance across 18 scaled features.
- **Benford's Law Forensic Scoring:** First-digit logarithmic frequency distribution testing and buyer-level Mean Absolute Deviation (MAD) accounting heuristics.
- **Contract Splitting (Smurfing) Detection:** 14-day rolling window clustering detecting tenders positioned immediately below statutory open-tendering ceilings (GFR Rule 157/161 thresholds: ₹5L, ₹10L, ₹25L, ₹50L, ₹1Cr, ₹5Cr, ₹10Cr).
- **Procedural & Timeline Auditing:** Detection of date recording anomalies, compressed submission windows (< 3 days), and weekend/off-hours publication patterns.
- **Explainable AI (XAI):** Natural language audit rationales translating mathematical indicators into plain-English findings for vigilance officers.
- **Auditor Dossier & Entity Syndicate UI:** Next.js 14 interactive workbench with entity network graph explorer, evidence panels, and case escalation workflows.

---

## 2. Repository Structure

```
EDI_SEMV/
├── README.md                      # System documentation & setup guide
├── PROJECT_ANALYSIS.md            # Comprehensive architectural & data engineering audit
├── PHASE_1_REPORT.md              # Phase 1 verification report (data fixes & safety net)
├── requirements.txt               # Pinned Python dependencies
├── data/
│   ├── processed/                 # Relational CSV tables (buyers, tenders, items, milestones)
│   └── scored/                    # Pipeline inference outputs (tenders_scored.csv)
├── sql/
│   ├── schema.sql                 # Production PostgreSQL DDL (9 normalized tables, UUIDs, ENUMs)
│   └── schema_design.md           # Entity-relationship design specification
├── src/
│   ├── cleaning/
│   │   └── clean_ted.py           # OCDS tender ingestion & relational cleaning
│   ├── features/
│   │   ├── benford.py             # Benford's Law MAD & round-number feature extractor
│   │   ├── contract_splitting.py  # Statutory threshold & rolling window detector
│   │   └── build_features.py      # Unified 64-feature extraction matrix
│   ├── ml/
│   │   ├── train_models.py        # RobustScaler + IsolationForest training & scoring
│   │   ├── risk_scorer.py         # Composite 0-100 calibrated risk scoring engine
│   │   ├── explainability.py      # SHAP TreeExplainer & natural language XAI generator
│   │   ├── run_ml_pipeline.py     # End-to-end batch pipeline execution runner
│   │   └── test_xai_and_pipeline.py # Model verification & sanity script
│   └── profile_datasets.py        # Raw dataset profiling & null distribution scanner
├── tests/                         # Pytest automated test suite (20 unit tests)
│   ├── test_benford.py            # Benford's Law & round-number tests
│   ├── test_contract_splitting.py # Threshold detection & rolling window tests
│   ├── test_date_window.py        # Normal, inverted, and compressed timeline tests
│   └── test_risk_scorer.py        # Score bounds [0, 100], weights, & stage gating tests
├── models/
│   └── isolation_forest.joblib    # Serialized trained model bundle (model, scaler, feature list)
├── outputs/                       # Audit reports & validation summaries
│   ├── ml_audit_report.md         # Anomaly risk distribution report
│   └── cleaning_report.md         # Ingestion record attrition & missing value report
└── frontend/                      # Next.js 14 App Router auditor workspace
    ├── package.json               # Node.js dependencies & scripts
    ├── src/
    │   ├── app/                   # App Router pages (overview, triage queue, dossiers, network)
    │   ├── components/            # Reusable UI (NetworkGraph, RiskBadge, EvidencePanel)
    │   ├── context/               # AuthContext (roles) & CaseContext (investigation state)
    │   └── mock/                  # Static mock collections
    └── tailwind.config.js         # Styling system configuration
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

### 3.3 Running the Automated Test Suite
Run the 20-test pytest verification suite covering all forensic modules and safety constraints:
```bash
pytest -v
```

---

## 4. Running the Machine Learning Pipeline

### 4.1 Execute End-to-End Scoring Pipeline
To engineer features, train the Isolation Forest anomaly detector, calculate calibrated composite risk scores, and generate auditor explanations:
```bash
python src/ml/run_ml_pipeline.py
```
**Outputs produced:**
- `data/scored/tenders_scored.csv` (34,232 scored rows with 69 feature/risk columns)
- `models/isolation_forest.joblib` (Trained model bundle)
- `outputs/ml_audit_report.md` (Executive risk distribution report)

### 4.2 Run Pipeline Sanity & XAI Verification
To verify model artifacts, test feature extraction on a sample slice, and compute sample SHAP tree attributions:
```bash
python src/ml/test_xai_and_pipeline.py
```

### 4.3 Data Cleaning (Optional — Requires Raw Data)
If raw OCDS source CSVs are placed in `data/raw/ted/`:
```bash
python src/cleaning/clean_ted.py
```
This reads raw source files, standardizes missing sentinels (`0` $\rightarrow$ `NULL`), enforces schema ENUMs, and outputs clean CSVs to `data/processed/`.

---

## 5. Running the Frontend Dashboard

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Start the Next.js local development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to:
   - **Public Landing Portal:** `http://localhost:3000`
   - **Auditor Login:** `http://localhost:3000/login`
   - **Auditor Dashboard:** `http://localhost:3000/overview`
   - **Triage Queue:** `http://localhost:3000/investigations/queue`
   - **Entity Network Explorer:** `http://localhost:3000/network`

---

## 6. Language & Compliance Standards

In accordance with statutory due process and vigilance standards:
- All automated flags, UI badges, and reports designate **risk indicators** or **unusual patterns** requiring human audit verification.
- Conclusive legal terms such as "fraud" or "corruption" are strictly reserved for post-inquiry judicial/CVC findings and are never asserted automatically against any named vendor or buyer entity.