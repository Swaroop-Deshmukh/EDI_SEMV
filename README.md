# AI Public Procurement Auditor (EDI_SEMV)

[![CI Pipeline](https://github.com/Swaroop-Deshmukh/EDI_SEMV/actions/workflows/ci.yml/badge.svg)]()
[![Tests](https://img.shields.io/badge/pytest-127%20passed%2C%200%20skipped-brightgreen.svg)]()
[![Backend Coverage](https://img.shields.io/badge/backend%20coverage-86.5%25-brightgreen.svg)]()
[![Python](https://img.shields.io/badge/python-3.11%20%7C%203.12%20%7C%203.13-blue.svg)]()
[![Next.js](https://img.shields.io/badge/Next.js-14.2%20(standalone)-black.svg)]()
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20Alpine-336791.svg)]()
[![Docker](https://img.shields.io/badge/Docker-compose%20v2-2496ED.svg)]()

An end-to-end anomaly detection, forensic accounting, and audit triage platform for public procurement in India. Built for the Comptroller and Auditor General / State Anti-Corruption Bureau auditors to detect collusive bidding, contract splitting (smurfing), process subversion, and Benford's Law anomalies across **34,232 tenders** totaling **₹1.02 Trillion** in contract value.

---

## 1. Architecture Overview

```mermaid
graph TD
    User["Auditor / Investigator Browser"] -->|Port 3000| Frontend["Next.js 16 Frontend Container<br/>(Standalone Node 22)"]
    Frontend -->|Reverse Proxy / REST| Backend["FastAPI Backend Container<br/>(Python 3.11+ Multi-Stage)"]
    
    subgraph "FastAPI Microservices & Telemetry"
        Backend --> Auth["RBAC & DPDPA PII Masking"]
        Backend --> Scheduler["APScheduler Beat<br/>(Scheduled Ingestion/Rescoring)"]
        Backend --> Metrics["Prometheus Telemetry (/metrics)"]
        Backend --> JSONLogs["Structured JSON Logging"]
        Backend --> Labels["Auditor Dispositions & Feedback Loop"]
    end

    Backend -->|PostgreSQL TCP:5432| DB[("PostgreSQL 16 Alpine<br/>Relational & Audit Database")]
    
    subgraph "Database Tables"
        DB --- Tenders["tenders, buyers, items, milestones"]
        DB --- Scores["tender_scores, ml_anomalies"]
        DB --- Cases["investigations, case_evidence, notes"]
        DB --- Audit["audit_log, pipeline_runs, auditor_labels"]
    end

    PipelineJob["One-Shot Pipeline Job Container<br/>(Alembic + load_postgres + ML scoring)"] -->|One-shot seed & upgrade| DB
```

---

## 2. Quickstart & Deployment Options

### Option A: One-Command Docker Compose (Recommended for Production & Clean Verification)

On any machine with Docker and Docker Compose:

```bash
# 1. Clone repository
git clone https://github.com/Swaroop-Deshmukh/EDI_SEMV.git
cd EDI_SEMV

# 2. Configure environment defaults
cp .env.example .env

# 3. Boot container cluster
docker compose up --build
```

#### What Docker Compose Does Automatically:
1. Boots `db` (PostgreSQL 16 Alpine) with healthcheck verification (`pg_isready`).
2. Runs `pipeline` (one-shot migration & data seeder) which executes:
   - `alembic upgrade head`
   - `python -m src.db.load_postgres` (loads OCDS tender, buyer, item data)
   - Baseline ML scoring & pipeline run telemetry
3. Launches `backend` (FastAPI + APScheduler on `http://localhost:8000`) once the pipeline job successfully completes.
4. Launches `frontend` (Next.js 16 standalone on `http://localhost:3000`) once the backend health probe reports healthy.

---

### Option B: Local Bare-Metal / Virtual Environment (Development Setup)

Prerequisites: Python 3.11+ (or 3.12/3.13), Node.js 18+, and PostgreSQL 15+ running on port 5432.

```bash
# 1. Clone & create environment
git clone https://github.com/Swaroop-Deshmukh/EDI_SEMV.git
cd EDI_SEMV
python -m venv venv
# Linux/macOS:
source venv/bin/activate
# Windows PowerShell:
.\venv\Scripts\Activate.ps1

# 2. Install backend dependencies
pip install -r requirements.txt

# 3. Setup PostgreSQL databases
createdb procurement_db
createdb procurement_test_db
cp .env.example .env

# 4. Run migrations and seed data
alembic upgrade head
python -m src.db.load_postgres
python -c "from backend.services.pipeline_job import execute_pipeline_job; execute_pipeline_job(trigger_type='manual')"

# 5. Start backend development server (in Terminal 1)
uvicorn backend.main:app --reload --port 8000

# 6. Install & run frontend (in Terminal 2)
cd frontend
npm install
npm run dev
# Accessible at http://localhost:3000
```

---

## 3. Web & API Access Endpoints

| Service / Interface | URL | Authentication / Role |
|---|---|---|
| **Public Landing Page** | [http://localhost:3000](http://localhost:3000) | Public |
| **Auditor Login** | [http://localhost:3000/login](http://localhost:3000/login) | Public / Demo accounts |
| **Vendor Registry** | [http://localhost:3000/entities/vendors](http://localhost:3000/entities/vendors) | Auditor / Senior Auditor / Admin |
| **Executive Dashboard** | [http://localhost:3000/overview](http://localhost:3000/overview) | Viewer / Auditor / Senior / Admin |
| **Triage & Investigation Queue** | [http://localhost:3000/investigations/queue](http://localhost:3000/investigations/queue) | Auditor / Senior Auditor / Admin |
| **Evidence & Case Management** | [http://localhost:3000/investigations/cases](http://localhost:3000/investigations/cases) | Senior Auditor / Admin |
| **Auditor Labels & Dispositions** | `POST /api/v1/labels` | Auditor / Senior Auditor / Admin |
| **Labels Summary Statistics** | `GET /api/v1/labels/stats` | Auditor / Senior Auditor / Admin |
| **Labels Export (JSON/CSV)** | `GET /labels/export` (or `/api/v1/labels/export`) | Senior Auditor / Admin |
| **API Interactive Docs (Swagger)** | [http://localhost:8000/docs](http://localhost:8000/docs) | Developer / Auditor |
| **Prometheus Metrics** | [http://localhost:8000/metrics](http://localhost:8000/metrics) | Monitoring / Prometheus Scraper |
| **Liveness & Readiness Health Probes** | `http://localhost:8000/health` & `/ready` | Container orchestrator / K8s |

### Demo Accounts (Development Only)

When `SEED_DEMO_USERS=true` (the default outside production) the backend creates these accounts at startup with real PBKDF2 password hashes. Every login is verified server-side; a `requested_role` can only lower a session's privilege, never raise it.

All demo accounts share the password **`Auditor@2026`** (set `DEMO_USER_PASSWORD` to change it).

| Email | Employee ID (login screen) | Role |
|---|---|---|
| `rajesh.sharma@audit.gov.in` | `AUD-8842` | Auditor |
| `sunita.deshmukh@audit.gov.in` | `SAUD-1092` | Senior Auditor |
| `vikram.rao@gov.in` | `ADM-0041` | Administrator |
| `auditor@assam.gov.in` / `senior.auditor@assam.gov.in` / `admin@assam.gov.in` | — | Auditor / Senior Auditor / Administrator |
| `public@assam.gov.in` | — | Public (API only; masked data) |

The header role switcher and login-page persona buttons appear only in demo mode (`NEXT_PUBLIC_DEMO_MODE`, default on). They sign in to the persona's demo account.

### Production Configuration Guard

With `ENVIRONMENT=production` the API **refuses to start** if `JWT_SECRET_KEY` is the built-in dev key or shorter than 32 characters, if `CORS_ORIGINS` contains `*`, or if `SEED_DEMO_USERS` is enabled.

### Government SSO (OpenID Connect)

Set all of `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_AUTHORIZATION_ENDPOINT`, `OIDC_TOKEN_ENDPOINT` and `OIDC_JWKS_URI` (plus `OIDC_REDIRECT_URI`, default `http://localhost:3000/login/sso`) to enable a "Continue with …" button on the login page. The backend runs the authorization-code flow: a signed `state` carries a nonce, and the ID token is verified against the provider's JWKS (signature, issuer, audience, expiry, nonce, `email_verified`). Only users that already exist and are active may sign in, and their role comes from the database, never from the provider. Without these settings the SSO endpoints return `501` and the button is hidden.

### Rate Limiting

Set `REDIS_URL` (Docker Compose does) so that every API worker shares one fixed-window counter. Without it, or while Redis is unreachable, each process falls back to its own in-memory limiter.

### Interface

The frontend is a dark "audit console" with a light theme toggle in the header (saved per browser). Press `Ctrl+K` / `⌘K` for the command palette, which searches tenders, vendors and departments. `/network` shows an interactive vendor–project graph of repeat World Bank contract winners (or co-bidding links once bid rosters are loaded).

---

## 4. Monitoring & Telemetry

### 4.1 Prometheus Metrics (`/metrics`)
Real-time metrics exported in standard Prometheus format:
- `procurement_http_requests_total`: Labeled by HTTP method, route, and status code.
- `procurement_http_request_duration_seconds`: Latency histogram with 11 buckets (5ms–10s).
- `procurement_tenders_total`: Total tenders currently monitored.
- `procurement_high_risk_tenders_total`: Number of tenders flagged as High or Critical risk.
- `procurement_active_investigations_total`: Open investigation dossiers.
- `procurement_pipeline_runs_total`: Pipeline runs labeled by trigger type (`scheduled`, `manual`).
- `procurement_pipeline_last_run_duration_seconds`: Execution duration of the last ingestion cycle.

### 4.2 Structured JSON Logging
Enable JSON logging in `.env` with `LOG_FORMAT=json`:
```json
{"timestamp": "2026-10-21T09:30:15.123456Z", "level": "INFO", "logger": "pipeline_job", "message": "Completed pipeline execution successfully in 1.45s.", "module": "pipeline_job", "lineno": 115}
```

---

## 5. Automated Pipeline Ingestion & Rescoring

### 5.1 Recurring Scheduler
The backend includes a built-in background scheduler (APScheduler) running every 6 hours (`SCHEDULER_INTERVAL_HOURS=6`). It recomputes risk scores, logs duration and counts, and updates gauges.

### 5.2 Manual Pipeline Trigger via API
```bash
curl -X POST http://localhost:8000/api/v1/pipeline/run \
  -H "Authorization: Bearer <SENIOR_AUDITOR_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"trigger_type": "manual"}'
```

---

## 6. Feedback Loop & Explainable Model Retraining

The platform incorporates an auditor disposition feedback loop that bridges manual investigative findings into machine learning model adaptation:

### 6.1 Auditor Dispositions
Auditors review flagged notices and record determinations (`Confirmed Issue`, `False Positive`, or `Needs Info`) with rationale and audit timestamps via `POST /api/v1/labels`. Dispositions are stored in an append-only, immutable PostgreSQL table guarded by database triggers.

### 6.2 Retraining Safeguards (`src/ml/retrain.py`)
- **Dormancy Safeguard:** Supervised retraining cleanly refuses to run with fewer than 200 labeled cases (`Confirmed Issue` / `False Positive`), logging a clear explanatory warning.
- **Holdout Evaluation & Champion-Challenger:** When >= 200 labels exist, the pipeline trains a `HistGradientBoostingClassifier` on a 70/30 train-test split, compares test-set ROC-AUC against the baseline unsupervised Isolation Forest model, and promotes the model to `models/promoted_retrained_model.joblib` only if performance strictly improves.
- **Execution:**
  ```bash
  python src/ml/retrain.py
  ```

---

## 7. Load Testing & Performance Benchmarking

A complete benchmarking suite is provided for both automated in-process profiling and distributed Locust runs across the full 34,232 tender dataset:

```bash
# In-process latency distribution & PostgreSQL EXPLAIN plan runner
python scripts/load_test.py --iterations 30

# Distributed Locust runner (UI on http://localhost:8089)
locust -f locustfile.py --host http://localhost:8000
```

Performance benchmarks confirm:
- `p50` latency < 110ms across all primary endpoints.
- Database query execution time < 45ms even with 34,232-row joined pagination and full-text search.

---

## 8. Database Backup & Disaster Recovery

Comprehensive backup and restore scripts with gzip compression:

```bash
# Perform compressed backup
python scripts/backup_db.py
# (Backup written to backups/procurement_backup_YYYYMMDD_HHMMSS.sql.gz)

# Restore from backup archive
python scripts/restore_db.py backups/procurement_backup_20261021_082904.sql.gz

# Or using Shell scripts (Linux/macOS)
./scripts/backup_db.sh
./scripts/restore_db.sh backups/procurement_backup_20261021_082904.sql.gz
```

---

## 9. CI Pipeline & Quality Assurance

The repository includes a strict GitHub Actions CI workflow (`.github/workflows/ci.yml`):
- **Backend Quality:**
  - `ruff check .` (Python linting)
  - `ruff format --check .` (Formatting hygiene)
  - `mypy backend src` (Static typing across 77 files)
  - `pytest --cov=backend --cov-fail-under=70` (127 tests passed, 0 skipped)
- **Frontend Quality:**
  - `npm run lint` (Next.js ESLint)
  - `npx tsc --noEmit` (TypeScript typecheck)
  - `npm run build` (Next.js standalone production build across 22 routes)
- **Container Build Check:** Multi-stage image build testing for `Dockerfile.backend` and `frontend/Dockerfile`.

### Pre-commit Hooks
Install pre-commit hooks locally:
```bash
pip install pre-commit
pre-commit install
```
Enforces Ruff formatting, code hygiene, and secret scanning via Gitleaks before each commit.

---

## 10. Runbook & Operational Procedures

For detailed instructions on deployment, database rollback, zero-downtime maintenance, and disaster recovery, consult the [Production Operations Runbook](docs/runbook.md).