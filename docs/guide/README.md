# AI Public Procurement Auditor — Repository Onboarding Guide

Welcome to the comprehensive technical documentation and onboarding guide for the **AI Public Procurement Auditor** (Assam OCDS & World Bank Procurement Forensic Surveillance Platform).

This repository combines **unsupervised machine learning**, **forensic accounting heuristics (Benford's Law, GFR contract splitting)**, and a **FastAPI + Next.js App Router** architecture to detect anomalous bidding patterns, single-bidder risks, and collusion rings across public contracts.

---

## Guide Index

| Chapter | File Link | Focus & Core Content |
|---------|-----------|----------------------|
| **01** | [**01_OVERVIEW.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/01_OVERVIEW.md) | High-level system goals, what the system can and cannot prove, complete repository folder map, and the 15 most important files to read first. |
| **02** | [**02_END_TO_END_FLOW.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/02_END_TO_END_FLOW.md) | Step-by-step tracing of **one tender** from raw CSV to screen, and **one user action** (case creation, escalation, audit logging) with ASCII flow diagrams. |
| **03** | [**03_DATASETS.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/03_DATASETS.md) | Complete dataset registry: row counts, schemas, data lineage, missing data handling, and the 24k vs 35k awards gap. |
| **04** | [**04_DATABASE.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/04_DATABASE.md) | PostgreSQL schema reference (11 tables), entity-relationship text diagram, Alembic migration history, and deduplication logic. |
| **05** | [**05_ML_AND_SCORING.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/05_ML_AND_SCORING.md) | Feature engineering formulas for 18 features, Benford's Law, contract splitting algorithms, Isolation Forest parameters, SHAP XAI, and retraining dormancy. |
| **06** | [**06_BACKEND.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/06_BACKEND.md) | FastAPI architecture, request lifecycle, JWT auth, RBAC permissions, DPDPA PII masking, and complete 32-endpoint API reference table. |
| **07** | [**07_FRONTEND.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/07_FRONTEND.md) | Next.js 16 App Router layout, page reference table, API client generation, React Context state, and trilingual i18n support (English, Hindi, Assamese). |
| **08** | [**08_TECH_STACK.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/08_TECH_STACK.md) | Complete technology inventory with version justifications, Docker compose multi-container orchestration, CI workflows, and Prometheus monitoring. |
| **09** | [**09_HOW_TO_CHANGE_THINGS.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/09_HOW_TO_CHANGE_THINGS.md) | **The Developer Cookbook**: 10 step-by-step modification recipes (adding features, changing risk weights, migrations, new endpoints, frontend pages, tests). |
| **10** | [**10_RUN_AND_DEBUG.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/10_RUN_AND_DEBUG.md) | Operational manual: Docker vs native commands, structured JSON log analysis, direct PostgreSQL queries, cURL API recipes, and troubleshooting matrix. |
| **11** | [**11_GOTCHAS_AND_OPEN_ITEMS.md**](file:///c:/MY_DATA/EDI_SEMV/docs/guide/11_GOTCHAS_AND_OPEN_ITEMS.md) | Transparent review of technical debt, npm audit CVE breakdown, dead dependencies (`next-intl`), inverted dates, and architectural limitations. |

---

## 7-Day Mastery Study Plan

Follow this structured day-by-day roadmap to understand the entire architecture, run verification commands, and complete hands-on modification exercises:

### Day 1: Project Overview & Environment Setup
- **Read**: [01_OVERVIEW.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/01_OVERVIEW.md) and [10_RUN_AND_DEBUG.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/10_RUN_AND_DEBUG.md).
- **Run**: Start the full stack with Docker Compose:
  ```bash
  docker compose up --build -d
  ```
- **Hands-On Exercise**: Verify that `/health` and `/ready` return status 200, log in to the frontend at `http://localhost:3000` using `auditor@procurement.gov.in`, and navigate through the dashboard.

### Day 2: The Data Layer & Lineage
- **Read**: [03_DATASETS.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/03_DATASETS.md) and [04_DATABASE.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/04_DATABASE.md).
- **Run**: Connect to PostgreSQL and verify row counts across all tables:
  ```bash
  python scripts/verify_counts.py
  ```
- **Hands-On Exercise**: Run a SQL query in `psql` to find all tenders where `date_inversion_flag = 1` and observe how their `submission_window_days` are handled.

### Day 3: End-to-End Tracing
- **Read**: [02_END_TO_END_FLOW.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/02_END_TO_END_FLOW.md).
- **Run**: Query a single tender via cURL and trace its fields through backend services:
  ```bash
  curl -s http://localhost:8000/api/v1/tenders/ocds-k250bf-0001
  ```
- **Hands-On Exercise**: In the frontend UI, open a critical tender dossier, inspect its SHAP feature waterfall chart, and click **"Open Investigation Case"** to create an official case file.

### Day 4: Machine Learning & Risk Scoring
- **Read**: [05_ML_AND_SCORING.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/05_ML_AND_SCORING.md).
- **Run**: Execute the retraining feedback loop script to observe the safe dormancy refusal message:
  ```bash
  python -m src.ml.retrain
  ```
- **Hands-On Exercise**: Load `models/isolation_forest.joblib` in Python and inspect the model's 18 feature names and top tree split thresholds.

### Day 5: Backend API, Security & RBAC
- **Read**: [06_BACKEND.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/06_BACKEND.md).
- **Run**: Run the backend security and RBAC test suite:
  ```bash
  pytest tests/test_security_rbac.py -v
  ```
- **Hands-On Exercise**: Call `/api/v1/tenders` as an unauthenticated (Public) user and observe that contractor PAN and GSTIN identifiers are automatically redacted by the DPDPA masking middleware.

### Day 6: Frontend App Router & UI Architecture
- **Read**: [07_FRONTEND.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/07_FRONTEND.md) and [08_TECH_STACK.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/08_TECH_STACK.md).
- **Run**: Execute frontend production build and Playwright test check:
  ```bash
  cd frontend && npm run build
  ```
- **Hands-On Exercise**: Use the language switcher in the top navigation header to toggle between English, Hindi, and Assamese, and examine how `LanguageContext` dynamically re-renders strings without page reloads.

### Day 7: Hands-On Customization & Developer Cookbook
- **Read**: [09_HOW_TO_CHANGE_THINGS.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/09_HOW_TO_CHANGE_THINGS.md) and [11_GOTCHAS_AND_OPEN_ITEMS.md](file:///c:/MY_DATA/EDI_SEMV/docs/guide/11_GOTCHAS_AND_OPEN_ITEMS.md).
- **Run**: Follow **Recipe 2** to change the `critical_cutoff` from `75.0` to `80.0` in `config/pipeline.yaml`.
- **Hands-On Exercise**: Re-score the dataset using the verification snippet in Recipe 2, verify that the number of Critical tenders changes, and refresh the UI dashboard to see the real-time effect.
