# PROJECT_ANALYSIS.md — Architectural and Data Engineering Assessment

**Project:** AI Public Procurement Auditor (EDI_SEMV)  
**Date:** October 20, 2026  
**Auditor / Architect:** Senior Software Architect & Principal Data Engineer  
**Repository Working Copy:** `c:\MY_DATA\EDI_SEMV`  
**Repository Commit Reference:** `83864c87847a9d424381be282ca3c65296bdf945`  

---

## Executive Summary

The AI Public Procurement Auditor is an anomaly detection and oversight system designed to identify corruption, bid-rigging, and procedural non-compliance in Indian public procurement. The repository analyzes an Open Contracting Data Standard (OCDS) dataset of 34,232 public tenders from Assam (FY 2016–2022) totaling ₹1.02 Trillion in volume, cross-referenced with World Bank contract award catalogs. The project is currently an early prototype/MVP split into two disconnected silos: an offline Python data cleaning and unsupervised Machine Learning pipeline (`scikit-learn` Isolation Forest, Benford’s Law, and contract-splitting heuristics), and a Next.js 14 web dashboard. Crucially, the frontend operates entirely on client-side in-memory mock data with zero API or database integration. Furthermore, a severe date calculation flaw in `src/features/build_features.py` (lines 24–29) produces negative submission windows for 10,197 tenders (29.79% of the dataset), distorting risk scoring across the corpus. While the 9-table relational database design in `sql/schema.sql` is well structured, no active database loader exists, and raw source datasets are absent from the repository due to `.gitignore` exclusions. Production readiness requires establishing a unified backend API (e.g., FastAPI), fixing the date calculation pipeline, loading PostgreSQL, integrating Explainable AI (SHAP) directly into the UI, and enforcing statutory security controls under India's Digital Personal Data Protection Act.

---

## 1. PROJECT OVERVIEW

### 1.1 Problem Statement & Target Personas
The system targets corruption risks, anti-competitive collusion, and procedural non-compliance in Indian public sector procurement. Under the Central Vigilance Commission (CVC) guidelines and General Financial Rules (GFR 2017), government procurement requires competitive parity, fair publication windows, and avoidance of artificial contract splitting.

The system targets four primary user personas (demonstrated in UI roles and schema definitions):
1. **Public Procurement Auditors:** Operational auditors conducting preliminary triage of tenders flagged for procedural non-compliance (e.g., single-bidder monopolies, shortened bidding windows). Represented in frontend authentication (`frontend/src/mock/auth.ts`, lines 14–23) and case management (`frontend/src/context/CaseContext.tsx`, lines 47–50).
2. **Senior Vigilance Officials / Chief Vigilance Officers (CVOs):** Senior oversight officers reviewing escalated cases, approving formal inquiry reports, and monitoring department-wide anomaly rates (`frontend/src/mock/auth.ts`, lines 24–32; `frontend/src/app/overview/page.tsx`, lines 112–117).
3. **Procuring Authorities / Government Departments:** Government buying entities (such as Public Works, Health, and Water Resources departments in Assam) monitored for systemic compliance deviations (`sql/schema.sql`, lines 108–117; `data/processed/buyers.csv`).
4. **Vendors & Citizen Stakeholders (Public Accountability):** The landing page provides a public transparency portal allowing citizens and suppliers to search published tenders and verify "AI Screened" integrity ratings (`frontend/src/app/page.tsx`, lines 354–448).

### 1.2 Tender Lifecycle Coverage
Public procurement operates across six canonical stages. The repository’s current operational coverage across these stages is detailed below:

| Lifecycle Stage | Expected Real-World Workflow | Current Repo Implementation | Repository Evidence |
|---|---|---|---|
| **1. Notice (NIT)** | Notice Inviting Tender published with scope, estimated budget, submission deadlines. | **Fully Implemented** (historical). Ingested, cleaned, profiled, and scored across 34,232 tenders. | `src/cleaning/clean_ted.py` (lines 122–141), `data/processed/tenders.csv`, `sql/schema.sql` (lines 129–173). |
| **2. Bidding** | Submission of technical and financial bids by vendors, receipt of security deposits (EMD). | **Stubbed / Synthetic**. The raw TED dataset only provides an aggregate count (`number_of_tenderers`); individual bids and bidders are simulated in the UI. | `outputs/worldbank_data_gap_analysis.md` (lines 42–45), `frontend/src/mock/contracts.ts` (lines 19–20), `sql/schema.sql` (lines 153). |
| **3. Evaluation** | Technical vetting, financial bid opening (L1 determination), qualification scoring. | **Partial**. Stage captured as an ENUM (`Technical Evaluation`, `Financial Evaluation`), but bid sheets and comparative statements are missing. | `sql/schema.sql` (lines 61–73), `src/cleaning/clean_ted.py` (lines 60–64). |
| **4. Award** | Letter of Acceptance (LoA), Award of Contract (AOC) announcement, bidder notification. | **Partial**. AOC status recorded in tender stages, and 42 high-confidence links matched to World Bank awards; no native state award data. | `outputs/ted_worldbank_linkage_analysis.md` (lines 52–65), `sql/schema.sql` (lines 255–292). |
| **5. Contract** | Formal contract execution, performance guarantees, terms of reference. | **Mocked / Cross-Dataset Bridge**. Foreign World Bank contracts modeled; internal contracts mocked in frontend. | `sql/schema.sql` (lines 302–320), `frontend/src/mock/contracts.ts` (lines 28–170). |
| **6. Monitoring** | Milestone delivery, line-item invoice auditing, payments, variation orders. | **Stubbed**. Schema tables forward-declared (`invoices`, `invoice_items`), but data extraction pipeline is unbuilt. | `sql/schema.sql` (lines 328–386), `src/cleaning/clean_ted.py` (lines 548–549). |

### 1.3 Development Stage Assessment: Prototype / Early MVP
The project is currently an **Early-Stage Prototype / Proof of Concept (PoC)**:
- **Backend / Data:** A functioning batch data transformation and ML inference pipeline operates on local CSV files (`src/cleaning/clean_ted.py`, `src/ml/run_ml_pipeline.py`).
- **Database:** A comprehensive PostgreSQL DDL exists (`sql/schema.sql`), but is not instantiated; no database connection or ingestion code exists.
- **Frontend:** A Next.js 14 dashboard exists with mock data, but is **100% disconnected** from the data pipeline and machine learning models.
- **API:** There is no API layer (0 REST or GraphQL routes).

---

## 2. WHAT IS IMPLEMENTED

### 2.1 Inventory of Modules and Features

| Module / Feature Name | What It Does | Files Involved | Implementation Status |
|---|---|---|:---:|
| **Raw Dataset Profiler** | Scans raw TED CSVs and World Bank JSONL to compute null rates, unique IDs, value min/max, and date ranges into a profiling CSV. | `src/profile_datasets.py` (lines 1–258), `outputs/data_profile.csv` | **Complete** (for raw inputs) |
| **TED Data Cleaning Pipeline** | Standardizes column casing, converts zero-value sentinels to NULL, normalizes ENUMs, validates UUIDs, and generates 4 relational CSV tables. | `src/cleaning/clean_ted.py` (lines 1–796), `cleaning_report.md` | **Complete** |
| **Benford's Law Forensic Feature Extractor** | Extracts first digits of tender values, computes buyer-level Mean Absolute Deviation (MAD), round-number flags, and normalized Benford anomaly scores. | `src/features/benford.py` (lines 1–92), `src/features/build_features.py` (lines 117–120) | **Complete** |
| **Contract Splitting Detector** | Identifies tenders positioned immediately below statutory limits (e.g. ₹5 Lakhs, ₹50 Lakhs) with rolling 14-day temporal activity clustering. | `src/features/contract_splitting.py` (lines 1–107), `src/features/build_features.py` (lines 124–133) | **Complete** |
| **Full Feature Engineering Engine** | Assembles 17 ML features including buyer/category log-value z-scores, submission window calculations, and bidder intensity ratios. | `src/features/build_features.py` (lines 1–140), `src/ml/train_models.py` (lines 8–26) | **Partially Broken** (Negative submission window bug) |
| **Isolation Forest Anomaly Model** | Fits an unsupervised `IsolationForest` (`n_estimators=200`, `contamination=0.05`) with `RobustScaler` and persists serialized model artifacts. | `src/ml/train_models.py` (lines 28–77), `models/isolation_forest.joblib` | **Complete** |
| **Composite Risk Scoring Engine** | Combines ML anomaly scores (35%), competition risk (25%), timing anomalies (20%), and forensic heuristics (20%) into a 0–100 calibrated score. | `src/ml/risk_scorer.py` (lines 4–116) | **Complete** |
| **Explainable AI (XAI) & Audit Rationales** | Computes SHAP TreeExplainer values and formats human-readable natural language findings for government oversight officers. | `src/ml/explainability.py` (lines 1–95), `src/ml/test_xai_and_pipeline.py` (lines 53–84) | **Partial** (SHAP sampled in test only; heuristics used in pipeline) |
| **Batch ML Pipeline Runner** | End-to-end execution script reading processed CSVs, training the model, generating scores, and emitting the final markdown audit report. | `src/ml/run_ml_pipeline.py` (lines 1–216), `outputs/ml_audit_report.md` | **Complete** |
| **Relational Database Schema** | PostgreSQL DDL with custom ENUMs, UUID primary keys, foreign key constraints, indexes, and bridge tables for cross-dataset matching. | `sql/schema.sql` (lines 1–437), `sql/schema_design.md` | **Complete** (DDL only; no ingestion scripts) |
| **Cross-Dataset Linkage Engine** | Deterministic matching engine linking Assam state tenders with World Bank contract awards via STEP reference numbers. | `outputs/ted_worldbank_linkage_analysis.md` (lines 1–182) | **Complete** (Analytical report only) |
| **Frontend Public Portal & Landing Page** | Public eProcurement transparency homepage featuring Rashtrapati Bhavan neoclassical aesthetic, metric ribbons, and public tender search. | `frontend/src/app/page.tsx` (lines 1–505) | **Complete** (UI only; mock-filtered) |
| **Frontend Auditor Dashboard & KPI Center** | Executive dashboard displaying risk spectrum breakdowns, priority investigation triage queue, and recent audit activity timelines. | `frontend/src/app/overview/page.tsx` (lines 1–317) | **Mocked** (Hardcoded JSX metrics) |
| **Investigation Dossier Workspace** | Multi-tab investigation workbench with interactive entity network graph, evidence panels, audit notes, and escalation modals. | `frontend/src/app/investigations/[id]/page.tsx` (lines 1–767) | **Mocked** (In-memory React context) |
| **Interactive Entity Network Graph** | SVG-based visualization rendering relationships between vendors, contracts, procuring buyers, common directors (DIN), and shared addresses. | `frontend/src/components/common/NetworkGraph.tsx` (lines 1–348), `frontend/src/mock/network.ts` | **Complete** (Visualization component; mock data) |
| **Audit Log & Role-Based Auth** | Multi-role user switcher ('Auditor', 'Senior Auditor', 'Administrator') with persistent session storage and system event logging. | `frontend/src/context/AuthContext.tsx` (lines 1–104), `frontend/src/app/security/audit-log/page.tsx` | **Mocked** (`localStorage` only) |
| **Invoice OCR & Item Matching Pipeline** | Scans PDF invoices to extract line items, quantities, and unit rates to cross-verify against tender classifications. | `sql/schema.sql` (lines 328–386), `src/cleaning/clean_ted.py` (lines 33, 548–549) | **Stubbed** (Schema only; Python code sets NULL) |

### 2.2 Main User Flows and API Endpoints

#### User Flows
1. **Auditor Anomaly Triage Flow:** Auditor logs in via `frontend/src/app/login/page.tsx` $\rightarrow$ views triage queue in `frontend/src/app/overview/page.tsx` $\rightarrow$ navigates to `frontend/src/app/investigations/queue/page.tsx` $\rightarrow$ selects high-risk tender $\rightarrow$ opens Investigation Workspace (`frontend/src/app/investigations/[id]/page.tsx`) $\rightarrow$ reviews XAI trigger, vendor graph, and timeline $\rightarrow$ attaches audit notes and evidence $\rightarrow$ escalates to Senior Review (`frontend/src/context/CaseContext.tsx`, lines 82–100).
2. **Entity & Vendor Collusion Investigation Flow:** Auditor navigates to `frontend/src/app/entities/vendors/page.tsx` $\rightarrow$ selects vendor (`frontend/src/app/entities/vendors/[id]/page.tsx`) $\rightarrow$ opens Entity Relationship Explorer (`frontend/src/app/network/page.tsx`) $\rightarrow$ evaluates shared corporate directors (DIN) and registered addresses (`frontend/src/mock/network.ts`, lines 100–128) $\rightarrow$ initiates inquiry case.
3. **Public Citizen Tender Search Flow:** Citizen accesses landing portal (`frontend/src/app/page.tsx`) $\rightarrow$ enters keywords/department $\rightarrow$ reviews closing dates and "AI Screened" integrity badges $\rightarrow$ views public procurement schedule (`frontend/src/app/page.tsx`, lines 393–446).

#### API Endpoints
**Not found in repo.**  
There are **zero API endpoints** implemented. No route handlers exist in `frontend/src/app/api/`, and no Python web framework (FastAPI, Flask, Django) is present in the codebase. All frontend pages directly import static TypeScript collections from `frontend/src/mock/` (`contracts.ts`, `vendors.ts`, `cases.ts`, `investigations.ts`, `network.ts`, `documents.ts`, `auditLogs.ts`).

### 2.3 ML, NLP, and Analytics Features

```
                         +-----------------------------------+
                         | 34,232 Processed Tenders (CSV)    |
                         +-----------------+-----------------+
                                           |
                                           v
                         +-----------------------------------+
                         | Feature Extraction Engine         |
                         | (src/features/build_features.py)  |
                         +-----------------+-----------------+
                                           |
        +------------------+---------------+------------------+------------------+
        |                  |                                  |                  |
        v                  v                                  v                  v
+---------------+  +---------------+                  +---------------+  +---------------+
| Timing / Cal  |  | Competition   |                  | Benford's Law |  | Splitting /   |
| (Window,      |  | (Single /     |                  | (MAD score,   |  | Thresholds    |
| Weekend)      |  | Zero Bidders) |                  | Round Nums)   |  | (14d Rolling) |
+-------+-------+  +-------+-------+                  +-------+-------+  +-------+-------+
        |                  |                                  |                  |
        +------------------+---------------+------------------+------------------+
                                           |
                                           v
                         +-----------------------------------+
                         | 17 Scaled Continuous Features     |
                         | (RobustScaler)                    |
                         +-----------------+-----------------+
                                           |
                                           v
                         +-----------------------------------+
                         | Unsupervised Isolation Forest     |
                         | (n_estimators=200, contam=0.05)   |
                         +-----------------+-----------------+
                                           |
                                           v
                         +-----------------------------------+
                         | Composite Calibrated Scoring      |
                         | 35% ML + 25% Comp + 20% Time +    |
                         | 20% Forensic (0-100 Score)        |
                         +-----------------+-----------------+
                                           |
                                           v
                         +-----------------------------------+
                         | Heuristic Natural Language XAI    |
                         | (src/ml/explainability.py)        |
                         +-----------------+-----------------+
                                           |
                                           v
                         +-----------------------------------+
                         | data/scored/tenders_scored.csv    |
                         +-----------------------------------+
```

- **Unsupervised Anomaly Detection:** Isolation Forest algorithm implemented in `src/ml/train_models.py` (lines 46–54) using `scikit-learn`. Evaluates multi-dimensional outlier distance across 17 engineered features.
- **Benford's Law First-Digit Analysis:** Implemented in `src/features/benford.py` (lines 4–91). Analyzes first-digit logarithmic distributions against theoretical probabilities (`log10(1 + 1/d)`) and calculates the Mean Absolute Deviation (MAD) per procuring department (line 73) based on Nigrini (2012) forensic thresholds.
- **Contract Splitting (Smurfing) Analytics:** Implemented in `src/features/contract_splitting.py` (lines 30–96). Detects artificial tender division intended to evade statutory open-tendering ceilings (GFR Rule 157/161 thresholds: ₹5 Lakhs, ₹10 Lakhs, ₹25 Lakhs, ₹50 Lakhs, ₹1 Crore, ₹5 Crores, ₹10 Crores) by computing a rolling 14-day temporal activity window per buyer and category.
- **Buyer & Category Empirical Z-Scores:** In `src/features/build_features.py` (lines 49–70), tender values are evaluated against the historical logarithmic median and standard deviation for each specific procuring buyer and procurement category.
- **Explainable AI (XAI):**
  - **SHAP TreeExplainer:** Function `compute_shap_explanations` in `src/ml/explainability.py` (lines 67–95) uses `shap.TreeExplainer` on the Isolation Forest to compute exact feature attributions.
  - **Rule-Based Explanation Generator:** Function `generate_auditor_explanation` in `src/ml/explainability.py` (lines 26–65) maps mathematical anomalies to domain-specific natural language justifications for oversight officers.
- **Document / OCR Extraction:** Forward-declared in schema comments (`sql/schema.sql`, lines 201–203, 353–355, 381–385), but **unimplemented** in Python. In `src/cleaning/clean_ted.py` (lines 548–549), `unit_price` and `quantity` are explicitly set to `pd.NA`.

### 2.4 Codebase Hygiene: Dead Code, Mocked Features, and Stubs
- **Unused Dependencies in `requirements.txt`:**
  - `xgboost>=2.0.0` is specified in `requirements.txt` (line 5), but is **never imported** anywhere in `src/`.
  - `scipy>=1.11.0` is specified in `requirements.txt` (line 4), but is **never imported** anywhere in `src/`.
- **SHAP Execution Disconnect:**
  - `shap` is imported in `src/ml/explainability.py` (line 3) and validated in `src/ml/test_xai_and_pipeline.py` (line 56), but is **omitted** from `src/ml/run_ml_pipeline.py`. As a result, the production scoring file `data/scored/tenders_scored.csv` contains zero SHAP attribution columns, relying solely on rule-based text strings.
- **Mocked Frontend Features:**
  - All contracts (`C-1042`, `C-889`, `C-1402`, `C-3091`, `C-2204`) in `frontend/src/mock/contracts.ts`.
  - All vendor PAN, GSTIN, and risk profiles in `frontend/src/mock/vendors.ts`.
  - Network graph connections (syndicate rings, DIN directors, shared addresses) in `frontend/src/mock/network.ts`.
  - Dossier creation, note appending, and timeline events in `frontend/src/context/CaseContext.tsx` (stored in ephemeral React state; reset upon browser reload).
  - Authentication in `frontend/src/context/AuthContext.tsx` (hardcoded passwords, mock users `usr-001` to `usr-003`, state persisted in `localStorage`).
- **Commented-Out / Dead Code:**
  - Minimal commented code; `tender_status` is explicitly dropped in `src/cleaning/clean_ted.py` (line 403) due to 100% "NA" values.
  - No explicit `TODO` or `FIXME` comments exist in any Python or TypeScript file.

---

## 3. DATASETS

```
+---------------------------------------------------------------------------------------+
|                                    RAW DATA SOURCES                                   |
|                                                                                       |
|   +------------------------------------+     +------------------------------------+   |
|   | TED (India OCDS Portal)            |     | World Bank Contract Awards         |   |
|   | data/raw/ted/*.csv (34,232 rows)   |     | (Catalog: 291,007 rows)            |   |
|   | [Source: State eProcure Portal]    |     | [Source: World Bank Finances API]  |   |
|   +-----------------+------------------+     +-----------------+------------------+   |
+---------------------|------------------------------------------|----------------------+
                      |                                          |
                      v (src/cleaning/clean_ted.py)              v (outputs/ted_worldbank_linkage_analysis.md)
+---------------------+------------------+     +-----------------+------------------+
| PROCESSED TABULAR DATASETS (Relational)|     | CROSS-DATASET LINKAGE              |
|                                        |     |                                    |
| * buyers.csv            (101 rows)     |     | * 42 High-Confidence Matches       |
| * tenders.csv           (34,232 rows)  | <---+ * Deterministic STEP Token Joins   |
| * items.csv             (34,232 rows)  |     |   (IN-IWT-*, IN-FREMAA-*, etc.)    |
| * tender_milestones.csv (68,464 rows)  |     |                                    |
+---------------------+------------------+     +------------------------------------+
                      |
                      v (src/ml/run_ml_pipeline.py)
+---------------------+------------------+
| SCORED DATASET & INFERENCE OUTPUTS     |
|                                        |
| * data/scored/tenders_scored.csv       |
|   (34,232 rows, 69 columns, 27.56 MB)  |
| * models/isolation_forest.joblib       |
| * outputs/ml_audit_report.md           |
+----------------------------------------+
```

### 3.1 Dataset Inventory & Technical Metrics

| Dataset Name | Physical Location | Format | File Size | Row Count | Col Count | Upstream Source | Primary Purpose |
|---|---|---|:---:|:---:|:---:|---|---|
| **Raw TED Main** | `data/raw/ted/main.csv` (gitignored; absent on disk) | CSV | ~13.8 MB | 34,232 | 26 | Assam State e-Procurement Portal (OCDS export) | Raw notice-stage tender registry |
| **Raw TED Documents** | `data/raw/ted/tender_documents.csv` (gitignored; absent) | CSV | ~1.4 MB | 34,232 | 3 | Assam State e-Procurement Portal (OCDS export) | Verification of document attachments |
| **Raw TED Milestones** | `data/raw/ted/tender_milestones.csv` (gitignored; absent) | CSV | ~4.6 MB | 34,232 | 9 | Assam State e-Procurement Portal (OCDS export) | Milestone dates (Pre-bid, Opening) |
| **Raw TED Fee** | `data/raw/ted/tender_participationFee.csv` (gitignored; absent) | CSV | ~1.7 MB | 34,232 | 3 | Assam State e-Procurement Portal (OCDS export) | Multi-currency bidding authorization flag |
| **World Bank JSONL** | `data/raw/worldbank/full.jsonl` (gitignored; absent) | JSONL | ~41.6 MB | 34,232 | Nested OCDS | World Bank / OCDS compiled snapshot | Redundant nested equivalent of TED CSVs |
| **World Bank Metadata** | `data/raw/metadata_contract_awards...json` | JSON | 10.7 KB | (Metadata) | 21 schema cols | World Bank Open Finances Portal | Schema dictionary for WB Contract Awards |
| **Processed Buyers** | `data/processed/buyers.csv` | CSV | 8.7 KB | 101 | 4 | Cleaned from `ted/main.csv` | Master registry of buying departments |
| **Processed Tenders** | `data/processed/tenders.csv` | CSV | 13.54 MB | 34,232 | 23 | Cleaned from `ted/main.csv` + `fee.csv` | Central fact table for tenders |
| **Processed Items** | `data/processed/items.csv` | CSV | 3.28 MB | 34,232 | 6 | Cleaned from `tenderclassification` | Line-item classifications per tender |
| **Processed Milestones**| `data/processed/tender_milestones.csv` | CSV | 8.03 MB | 68,464 | 6 | Cleaned from `tender_milestones.csv` | Flattened 1:N milestone dates |
| **Scored Tenders** | `data/scored/tenders_scored.csv` | CSV | 27.56 MB | 34,232 | 69 | Generated by `run_ml_pipeline.py` | Complete feature matrix + risk scores + XAI |

### 3.2 Data Quality Problems & Integrity Audits

1. **Negative Submission Windows (Severe Anomaly / Data Bug):**
   - **Evidence:** `src/features/build_features.py` (lines 24–29), `outputs/ml_audit_report.md` (lines 43–50).
   - **Finding:** In 10,197 records (29.79% of `data/scored/tenders_scored.csv`), `submission_window_days` is negative (minimum: -334.19 days). This occurs because `bid_opening_date` is chronologically recorded before `date_published` in the portal export. Because `build_features.py` flags any window `< 3.0` days as `is_extremely_short_submission = 1`, these negative values receive a 50-point penalty in `src/ml/risk_scorer.py` (line 36), falsely inflating the anomaly scores for nearly 30% of all tenders.
2. **Zero-Value Placeholder Sentinels (`estimated_value = 0`):**
   - **Evidence:** `outputs/estimated_value_zero_analysis.md` (lines 12–18), `src/cleaning/clean_ted.py` (lines 305–310).
   - **Finding:** 2,410 raw tenders recorded an estimated value of ₹0.00. Investigation confirmed these were high-value capital procurements (e.g., photocopiers, medical instruments) where procuring officers entered `0` as an input sentinel to withhold estimated budgets prior to bidding. `clean_ted.py` converted all 2,410 zero sentinels to `NULL` (combined with 5,617 originally missing rows for a total of 8,027 NULLs).
3. **Absence of Vendor & Award Data in Source:**
   - **Evidence:** `outputs/worldbank_data_gap_analysis.md` (lines 34–45), `cleaning_report.md` (lines 72–73).
   - **Finding:** The TED dataset contains only notice-stage procurement data (`initiationType: "tender"`). It contains zero fields for winning bidders, submitted prices, disqualified bidders, tax identifiers (PAN/GSTIN), or actual award values.
4. **World Bank / TED Structural Equivalence:**
   - **Evidence:** `dataset_relationships.md` (lines 51–74).
   - **Finding:** `data/raw/worldbank/full.jsonl` was initially presumed to be an independent World Bank award dataset, but audit confirmed it is a 100% identical nested JSON representation of the 34,232 tenders in `data/raw/ted/main.csv`.
5. **Raw Data Files Missing from Disk:**
   - **Evidence:** `.gitignore` (lines 73–75).
   - **Finding:** `data/raw/` is excluded from git tracking. Any fresh clone of this repository lacks raw source data and cannot re-execute `src/profile_datasets.py` or `src/cleaning/clean_ted.py` without manually sourcing the raw archives.

### 3.3 ETL Pipeline (Loading, Cleaning, and Updates)
- **Execution Mode:** 100% manual batch CLI execution (`python src/cleaning/clean_ted.py` followed by `python src/ml/run_ml_pipeline.py`).
- **Automated Scheduling:** None. No cron jobs, Airflow DAGs, Celery workers, or scheduled GitHub Actions exist in the repository.
- **Transformations:** Handled in Python via `pandas` (string stripping, date parsing, regex-based department code extraction, ENUM casting).

### 3.4 Licensing, Privacy, and Sensitivity
- **Public Procurement Records:** Sourced from state public procurement portals operating under Indian Right to Information (RTI) Act mandates.
- **World Bank Data:** Distributed under Creative Commons Attribution 4.0 International (CC BY 4.0) (`data_profile.md`, line 196).
- **Personal Data Protection Concerns:** While procurement notices are public, vendor director names, DIN numbers, and proprietary pricing are subject to compliance under India's **Digital Personal Data Protection Act (DPDPA), 2023**. Commercial identifiers (PAN/GSTIN) must be treated as sensitive business information with role-based masking.

---

## 4. TECH STACK

### 4.1 Languages, Frameworks, and Libraries

| Tier | Technology / Library | Version Specified | Source Reference |
|---|---|---|---|
| **Language (Backend / ML)** | Python | `>=3.11` (Runtime: CPython 3.13 observed in `__pycache__`) | `requirements.txt` |
| **Data Processing** | `pandas` | `>=2.0.0` | `requirements.txt` (line 1) |
| **Numerical Computing** | `numpy` | `>=1.24.0` | `requirements.txt` (line 2) |
| **Scientific Computing** | `scipy` | `>=1.11.0` *(Unused in code)* | `requirements.txt` (line 4) |
| **Machine Learning** | `scikit-learn` | `>=1.3.0` | `requirements.txt` (line 3) |
| **Gradient Boosting** | `xgboost` | `>=2.0.0` *(Unused in code)* | `requirements.txt` (line 5) |
| **Explainable AI (XAI)** | `shap` | `>=0.44.0` | `requirements.txt` (line 6) |
| **Model Serialization** | `joblib` | `>=1.3.0` | `requirements.txt` (line 7) |
| **Language (Frontend)** | TypeScript | `^5.7.3` | `frontend/package.json` (line 26) |
| **Frontend Framework** | Next.js (App Router) | `^14.2.24` | `frontend/package.json` (line 14) |
| **UI Library** | React / React DOM | `^18.3.1` | `frontend/package.json` (lines 15–16) |
| **Styling Engine** | TailwindCSS | `^3.4.17` | `frontend/package.json` (line 25) |
| **Iconography** | `lucide-react` | `^0.475.0` | `frontend/package.json` (line 13) |
| **CSS Utility Helpers** | `clsx` / `tailwind-merge` | `^2.1.1` / `^3.0.2` | `frontend/package.json` (lines 12, 17) |

### 4.2 Database, Search, Vector Stores, and Infrastructure
- **Relational Database:** PostgreSQL designed in `sql/schema.sql` (requires `pgcrypto` extension for `gen_random_uuid()`). **Not instantiated or connected** in application code.
- **Search Engine:** Simple substring search implemented in TypeScript (`frontend/src/mock/index.ts`, lines 27–111). No Elasticsearch, OpenSearch, or Postgres Full-Text Search.
- **Vector / Embedding Store:** Not found in repo.
- **Caching & Message Queues:** Not found in repo (no Redis, Memcached, RabbitMQ, or Kafka).
- **Containerization & Orchestration:** Not found in repo (no `Dockerfile`, `docker-compose.yml`, or Kubernetes manifests).
- **CI/CD & Environments:** Not found in repo (no `.github/workflows`, GitLab CI, or Jenkins pipelines).
- **Third-Party APIs:** None integrated.

### 4.3 Architecture & Data Flow Diagram

```
+---------------------------------------------------------------------------------------------------------------------------------+
|                                                   END-TO-END DATA ARCHITECTURE                                                  |
+---------------------------------------------------------------------------------------------------------------------------------+

  [SOURCE TIER]
  Assam State eProcure Portal (OCDS) + World Bank IPF Catalog
        |
        v (Manual download to data/raw/ - Currently gitignored)
  [INGESTION TIER]
  src/cleaning/clean_ted.py
  - Schema renaming (snake_case)
  - Sentinel handling (0 -> NULL)
  - ENUM classification & regex dept extraction
        |
        +-----------------------------------+
        v                                   v
  [STORAGE TIER (Target)]             [STORAGE TIER (Active)]
  PostgreSQL Relational DB            data/processed/
  (sql/schema.sql - 9 tables)         - buyers.csv (101)
  * Currently UNLOADED *              - tenders.csv (34,232)
                                      - items.csv (34,232)
                                      - tender_milestones.csv (68,464)
                                            |
                                            v
  [PROCESSING & ML TIER]
  src/features/build_features.py & src/ml/train_models.py
  - Timing & submission window calculation
  - Benford's Law Mean Absolute Deviation (MAD)
  - 14-day rolling window contract splitting heuristics
  - RobustScaler + IsolationForest (200 trees, 5% contamination)
  - Composite calibrated 0-100 scoring & rule-based XAI
        |
        v
  [ML OUTPUT ARTIFACTS]
  - data/scored/tenders_scored.csv (34,232 rows, 69 cols)
  - models/isolation_forest.joblib
  - outputs/ml_audit_report.md
        |
        X  <-- [CRITICAL ARCHITECTURAL GAP: Zero API or Database Connection]
        |
  [API TIER]
  **MISSING IN REPO** (No FastAPI, Express, or Next.js Route Handlers)
        |
        X
        |
  [UI & PRESENTATION TIER]
  frontend/ (Next.js 14 App Router)
  - Landing Portal: frontend/src/app/page.tsx
  - Auditor Dashboard: frontend/src/app/overview/page.tsx
  - Triage Queue: frontend/src/app/investigations/queue/page.tsx
  - Dossier Workspace: frontend/src/app/investigations/[id]/page.tsx
  - Entity Syndicate Graph: frontend/src/components/common/NetworkGraph.tsx
  * Currently reading 100% from frontend/src/mock/*.ts *
```

---

## 5. CODE AND ENGINEERING QUALITY

### 5.1 Project Structure & Modularity
- **Structure:** Clean separation of high-level concerns:
  - `src/cleaning/`: Ingestion, validation, and relational normalization.
  - `src/features/`: Specialized feature extractors (Benford, contract splitting, calendar metrics).
  - `src/ml/`: Training, scoring calibration, explainability, and pipeline verification.
  - `sql/`: DDL schema design and validation reports.
  - `frontend/`: Complete Next.js App Router workspace.
- **Modularity:** Python code is organized into reusable functions with strict type hinting in `clean_ted.py` and `risk_scorer.py`.
- **Duplication:** High architectural duplication between `outputs/` documents. Multiple overlapping gap analysis and profiling markdown documents repeat the same OCDS findings. In the frontend, KPI metrics are duplicated between `overview/page.tsx` and `page.tsx`.

### 5.2 Tests, Logging, and Error Handling
- **Automated Test Coverage: Near Zero.**
  - There is no unit test suite (`pytest`, `unittest`, `jest`, or `vitest`).
  - No `tests/` directory exists.
  - The sole validation script is `src/ml/test_xai_and_pipeline.py` (lines 1–88), which executes three runtime assertions against sample data.
- **Logging:**
  - `src/cleaning/clean_ted.py` uses standard Python `logging` (lines 45–56) with dual output: INFO to stdout and WARNING/ERROR to `outputs/invalid_records.log`.
  - `src/ml/run_ml_pipeline.py` relies exclusively on unformatted `print()` statements.
  - Frontend logs are mocked via `frontend/src/mock/auditLogs.ts`.
- **Error Handling:**
  - `clean_ted.py` implements explicit assertion barriers (lines 325–332) that halt execution if unexpected zero values or record counts occur.
  - `src/features/build_features.py` lacks defensive boundary checks, allowing negative dates to produce negative submission windows without raising warnings.

### 5.3 Configuration and Secrets Handling
- **Secrets Management:** Clean. No hardcoded API keys, database credentials, or private certificates exist in the repository.
- **Environment Handling:** No `.env` files, `.env.example`, or environment variable configuration files exist. Configuration parameters (such as `contamination=0.05` or rolling window days `14`) are hardcoded inside script function definitions.

### 5.4 Documentation Quality
- **Root README:** `README.md` is essentially empty (contains only `# EDI_SEMV`, 10 bytes).
- **Technical Reports:** In contrast to the README, the technical markdown documentation in `outputs/` and `sql/` is extensive:
  - `cleaning_report.md`: Documents record attrition and missing value conversions.
  - `dataset_relationships.md`: Documents join keys and foreign-key relationships.
  - `sql/schema_design.md`: Production-grade database design specification.
  - `outputs/ml_audit_report.md`: Distribution breakdown of ML anomaly scores.
  - `outputs/ted_worldbank_linkage_analysis.md`: Detailed cross-dataset STEP reference matching.

---

## 6. GAPS, RISKS AND IMPROVEMENTS NEEDED

### 6.1 High-Priority Issues

| Problem | Evidence (File & Line) | Recommended Fix | Effort |
|---|---|---|:---:|
| **Frontend-to-Backend Disconnect** | `frontend/src/mock/index.ts` (lines 1–112); absence of `frontend/src/app/api/` | Build a FastAPI backend service exposing endpoints for `/tenders`, `/buyers`, and `/investigations`; connect Next.js data fetching to live endpoints. | **L** |
| **Negative Submission Window Bug** | `src/features/build_features.py` (lines 24–29); `outputs/ml_audit_report.md` (lines 43–50) | Add sanity validation: `submission_window = max(0, window)`. Invert or flag inverted dates as `PORTAL_DATE_INVERSION_ERROR` rather than `is_extremely_short_submission`. | **S** |
| **Uninstantiated PostgreSQL Database** | `sql/schema.sql` (lines 1–437); absence of DB loader code | Write an automated ingestion script using SQLAlchemy or `psycopg3` to load `data/processed/*.csv` into PostgreSQL and verify referential constraints. | **M** |
| **Missing Raw Data in Repo** | `.gitignore` (lines 73–75); `data/raw/` absent on disk | Create a reproducible data retrieval script (`scripts/download_raw_data.py`) or publish sanitized raw CSV snapshots to remote artifact storage (S3/DVC). | **M** |
| **Absence of Vendor & Award Data in TED** | `outputs/worldbank_data_gap_analysis.md` (lines 34–45); `clean_ted.py` (lines 722–723) | Integrate state contract award releases (eProcure / GeM award packages) to populate actual winning vendor IDs, bid amounts, and contract dates. | **L** |
| **Mocked Authentication & Authorization** | `frontend/src/context/AuthContext.tsx` (lines 21–40, 70–73); `frontend/src/mock/auth.ts` | Replace `localStorage` mock authentication with NextAuth.js / Auth.js integrating OAuth2/OIDC, JWT sessions, and RBAC linked to a secure backend. | **M** |
| **SHAP Explanations Not Persisted** | `src/ml/run_ml_pipeline.py` (lines 60–63); `tenders_scored.csv` (0 SHAP cols) | Integrate batch SHAP computation or persist top-3 feature contribution values and directions directly into `tenders_scored.csv` for UI display. | **M** |

### 6.2 Medium-Priority Issues

| Problem | Evidence (File & Line) | Recommended Fix | Effort |
|---|---|---|:---:|
| **Unused Heavy ML Dependencies** | `requirements.txt` (lines 4–5: `xgboost`, `scipy`) | Either remove unused libraries to slim build footprint or integrate XGBoost as a supervised classifier once fraud labels are curated. | **S** |
| **Complete Lack of Automated Tests** | Repository root; only `src/ml/test_xai_and_pipeline.py` exists | Establish `pytest` suite for feature calculation unit tests and Playwright/Jest for frontend component and triage flow validation. | **M** |
| **Lack of Containerization (Docker)** | Absence of `Dockerfile` or `docker-compose.yml` | Create multi-stage `Dockerfile` for Next.js frontend and Python API, orchestrated via `docker-compose.yml` with a PostgreSQL service container. | **M** |
| **Unimplemented Invoice OCR Pipeline** | `sql/schema.sql` (lines 328–386); `clean_ted.py` (lines 548–549) | Implement OCR line-item extraction using Tesseract / AWS Textract / PaddleOCR to extract invoice items and link against `items.item_id`. | **L** |
| **Hardcoded Scoring Weights** | `src/ml/risk_scorer.py` (lines 55–60) | Move heuristic weights (35% ML, 25% Comp, 20% Timing, 20% Forensic) to a YAML configuration file (`config/scoring_rules.yaml`). | **S** |
| **Missing CI/CD Pipelines** | Absence of `.github/` directory | Configure GitHub Actions workflow for Python linting (`ruff`), type checking (`mypy`), Next.js linting (`next lint`), and automated testing. | **S** |

### 6.3 Low-Priority Issues

| Problem | Evidence (File & Line) | Recommended Fix | Effort |
|---|---|---|:---:|
| **Empty Root README** | `README.md` (contains only 10 bytes: `# EDI_SEMV`) | Author a comprehensive setup guide covering Python environment setup, Node.js frontend startup, data pipeline commands, and architecture diagrams. | **S** |
| **Frontend Multi-Language Toggle Non-Functional** | `frontend/src/app/page.tsx` (line 97: static "हिन्दी" button) | Implement `next-intl` or `react-i18next` to provide legitimate Hindi and Assamese localization for state procurement transparency. | **M** |
| **Overlapping Output Markdown Documents** | `outputs/` folder (9 markdown reports, several redundant) | Consolidate redundant data profiling reports into a centralized documentation index. | **S** |
| **Frontend Export Handlers Are Alert Stubs** | `frontend/src/app/procurement/contracts/page.tsx` (line 27: `alert(...)`) | Implement real CSV/PDF report download endpoints for contract registries and audit case summaries. | **S** |

---

## 7. RECOMMENDED ROADMAP

```
+--------------------------------------------------------------------------------------------------------+
|                                      RECOMMENDED IMPLEMENTATION ROADMAP                                |
+--------------------------------------------------------------------------------------------------------+

  PHASE 1: QUICK WINS (Weeks 1 - 2)
  ---------------------------------
  [X] Fix Negative Date Calculation Bug (src/features/build_features.py)
  [X] Remove Unused Dependencies (xgboost, scipy from requirements.txt)
  [X] Externalize Configuration Parameters (config/scoring.yaml)
  [X] Author Comprehensive Root README.md with Full Local Setup Instructions
  [X] Establish Basic pytest Unit Test Suite for Feature Transformations

  PHASE 2: SHORT-TERM MILESTONES (Months 1 - 2)
  ---------------------------------------------
  [ ] Instantiate PostgreSQL Database & Build Python Ingestion Loader (SQLAlchemy)
  [ ] Develop Unified FastAPI Backend Exposing Real Scored Tender Data
  [ ] Refactor Next.js Frontend to Replace Mock Collections with Live API Queries
  [ ] Persist Top SHAP Feature Attributions to Scored Datasets
  [ ] Containerize Architecture (Dockerfile + docker-compose with Postgres)
  [ ] Configure GitHub Actions CI/CD Pipeline (Lint, Build, Test)

  PHASE 3: LONG-TERM STRATEGIC GOALS (Months 3+)
  ----------------------------------------------
  [ ] Ingest GeM & State eProcure Award Packages (Fill Vendor & Bid Data Gaps)
  [ ] Build Real Vendor Collusion & Bid-Rigging Syndicate Network Graph Engine
  [ ] Implement Computer Vision / OCR Pipeline for Scanned Invoices (PaddleOCR)
  [ ] Integrate Supervised / Human-in-the-Loop Feedback Learning from Auditor Dispositions
  [ ] Enforce Production Security & DPDPA Compliance (OIDC, Audit Trail Encryption)
```

### 7.1 Quick Wins (1–2 Weeks)
1. **Fix the Date Parsing & Negative Window Bug:** Modify `src/features/build_features.py` to validate dates and handle inverted timelines cleanly. Re-run `src/ml/run_ml_pipeline.py` to regenerate corrected risk scores and audit reports.
2. **Author Root Documentation:** Replace the 10-byte `README.md` with a comprehensive project setup manual, operational guidelines, and architectural overview.
3. **Clean Up `requirements.txt`:** Remove `xgboost` and `scipy` or implement their intended features.
4. **Externalize Pipeline Parameters:** Move statutory threshold arrays and scoring weights into a clean `config/audit_rules.yaml`.
5. **Establish Basic Test Harness:** Add a `tests/` directory with unit tests for Benford extraction, threshold calculation, and date window edge cases.

### 7.2 Short Term (1–2 Months)
1. **PostgreSQL Ingestion Script:** Build a script (`src/db/load_postgres.py`) to instantiate `sql/schema.sql` and bulk-load `data/processed/*.csv`.
2. **Develop Unified REST API (FastAPI):** Create a backend service exposing paginated endpoints (`/api/v1/tenders`, `/api/v1/tenders/{id}`, `/api/v1/buyers`, `/api/v1/stats`) reading from PostgreSQL.
3. **Bridge Frontend to Live API:** Refactor Next.js data hooks in `frontend/src/` to replace `MOCK_CONTRACTS` and `MOCK_INVESTIGATIONS` with real data fetched from the API.
4. **Full XAI Integration:** Persist top SHAP feature attributions in the scored database and display dynamic waterfall charts in `frontend/src/app/investigations/[id]/page.tsx`.
5. **Containerize Application:** Write `Dockerfile` and `docker-compose.yml` defining the Next.js frontend, FastAPI backend, and PostgreSQL database.

### 7.3 Long Term (3+ Months)
1. **Contract Awards Ingestion Pipeline:** Ingest the actual World Bank Contract Awards CSV (291,007 rows) or GeM state award feeds to populate true vendor names, bid prices, and awarded contract values.
2. **Empirical Network Collusion Engine:** Replace the static mock network in `frontend/src/mock/network.ts` with a dynamic graph database (Neo4j or PostgreSQL recursive CTEs) detecting real corporate co-bidding, shared directors, and address clustering.
3. **Invoice OCR Pipeline:** Implement an OCR service using Tesseract or PaddleOCR to parse line items from invoice documents into `sql/schema.sql` tables `invoices` and `invoice_items`.
4. **Human-in-the-Loop Active Learning:** Incorporate auditor case dispositions ("Confirmed Fraud" vs "False Positive") into a supervised re-training loop.
5. **Statutory Compliance & Security Hardening:** Complete compliance auditing under the Digital Personal Data Protection Act (DPDPA), 2023, including automated PII masking of vendor PANs and immutable audit logging.

---

## 8. OPEN QUESTIONS FOR REPOSITORY OWNER

The following questions cannot be resolved from repo inspection and require clarification from the project owner:

1. **Original Source & Provenance of Raw TED Data:**  
   The raw files in `data/raw/ted/` are absent from the repository. What was the exact scraping or export mechanism used to obtain the 34,232 Assam OCDS tenders, and what is the protocol for obtaining updated records beyond FY 2022?
2. **Location of the Full World Bank Contract Awards Data File:**  
   `outputs/worldbank_contract_awards_profile.md` notes that only the metadata JSON (10.7 KB) was downloaded instead of the actual 107 MB CSV (291,007 rows). Is the full data file available on an external drive or cloud storage to execute the cross-dataset linkage?
3. **Target Deployment Infrastructure:**  
   Where is this system intended to be hosted (NIC National Cloud / MeghRaj, AWS GovCloud, on-premise state servers)? Are there specific database constraints (e.g., existing PostgreSQL / Oracle instances)?
4. **Intended Backend Architecture:**  
   Was the original intent to build a dedicated Python API (FastAPI/Flask) to serve the ML model directly, or to implement Next.js Server Actions / API Routes querying PostgreSQL directly?
5. **Source of Ground Truth / Historical Vigilance Labels:**  
   Does there exist any historical list of sanctioned vendors, CBI/ACB chargesheets, or CAG audit objections for Assam tenders that can be used to evaluate the true precision, recall, and false-positive rate of the Isolation Forest model?
6. **Integration with State Portals (eProcure / GeM):**  
   Is there planned direct API integration or automated scraping of the Assam e-procurement portal (`assamtenders.gov.in`) or the Government e-Marketplace (GeM)?
7. **Production Authentication Standards:**  
   What Single Sign-On (SSO) infrastructure is expected for government auditor access (e.g., Parichay / MeriPehchan National Single Sign-On, e-Pramaan, or LDAP)?
