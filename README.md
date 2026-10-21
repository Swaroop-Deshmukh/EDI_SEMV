# AI Public Procurement Auditor (EDI_SEMV)

[![CI Pipeline](https://github.com/Swaroop-Deshmukh/EDI_SEMV/actions/workflows/ci.yml/badge.svg)]()
[![Tests](https://img.shields.io/badge/pytest-65%20passed%2C%2025%20skipped-brightgreen.svg)]()
[![Backend Coverage](https://img.shields.io/badge/backend%20coverage-78%25-brightgreen.svg)]()
[![Python](https://img.shields.io/badge/python-3.11%20%7C%203.12%20%7C%203.13-blue.svg)]()
[![Next.js](https://img.shields.io/badge/Next.js-14.2%20(standalone)-black.svg)]()
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20Alpine-336791.svg)]()
[![Docker](https://img.shields.io/badge/Docker-compose%20v2-2496ED.svg)]()

An end-to-end anomaly detection, forensic accounting, and audit triage platform for public procurement in India. Built for the Comptroller and Auditor General / State Anti-Corruption Bureau auditors to detect collusive bidding, contract splitting (smurfing), process subversion, and Benford's Law anomalies across **34,232 tenders** totaling **₹1.02 Trillion** in contract value.

---

## 1. Architecture Overview

```mermaid
graph TD
    User["Auditor / Investigator Browser"] -->|Port 3000| Frontend["Next.js 14 Frontend Container<br/>(Standalone Node 20 SSR/SPA)"]
    Frontend -->|Reverse Proxy / REST| Backend["FastAPI Backend Container<br/>(Python 3.11 Multi-Stage)"]
    
    subgraph "FastAPI Microservices & Telemetry"
        Backend --> Auth["RBAC & DPDPA PII Masking"]
        Backend --> Scheduler["APScheduler Beat<br/>(Scheduled Ingestion/Rescoring)"]
        Backend --> Metrics["Prometheus Telemetry (/metrics)"]
        Backend --> JSONLogs["Structured JSON Logging"]
    end

    Backend -->|PostgreSQL TCP:5432| DB[("PostgreSQL 16 Alpine<br/>Relational & Audit Database")]
    
    subgraph "Database Tables"
        DB --- Tenders["tenders, buyers, items, milestones"]
        DB --- Scores["tender_scores, ml_anomalies"]
        DB --- Cases["investigations, case_evidence, notes"]
        DB --- Audit["audit_log, pipeline_runs"]
    end

    PipelineJob["One-Shot Pipeline Job Container<br/>(Alembic + load_postgres + ML scoring)"] -->|One-shot seed & upgrade| DB
```

---

## 2. One-Command Clean Launch

On any host with Docker and Docker Compose installed:

```bash
# 1. Clone repository
git clone https://github.com/Swaroop-Deshmukh/EDI_SEMV.git
cd EDI_SEMV

# 2. Configure environment defaults
cp .env.example .env

# 3. Boot container cluster
docker compose up --build
```

### What Docker Compose Does Automatically:
1. Boots `db` (PostgreSQL 16 Alpine) with healthcheck verification (`pg_isready`).
2. Runs `pipeline` (one-shot migration & data seeder) which executes:
   - `alembic upgrade head`
   - `python -m src.db.load_postgres` (loads OCDS tender, buyer, item data)
   - Baseline ML scoring & pipeline run telemetry
3. Launches `backend` (FastAPI + APScheduler on `http://localhost:8000`) once the pipeline job successfully completes.
4. Launches `frontend` (Next.js 14 standalone on `http://localhost:3000`) once the backend health probe reports healthy.

---

## 3. Web & API Access Endpoints

| Service / Interface | URL | Authentication / Role |
|---|---|---|
| **Public Landing Page** | [http://localhost:3000](http://localhost:3000) | Public |
| **Auditor Login** | [http://localhost:3000/login](http://localhost:3000/login) | Public / Seeded accounts |
| **Executive Dashboard** | [http://localhost:3000/overview](http://localhost:3000/overview) | Viewer / Auditor / Senior / Admin |
| **Triage & Investigation Queue** | [http://localhost:3000/investigations/queue](http://localhost:3000/investigations/queue) | Auditor / Senior Auditor / Admin |
| **Evidence & Case Management** | [http://localhost:3000/investigations/cases](http://localhost:3000/investigations/cases) | Senior Auditor / Admin |
| **API Interactive Docs (Swagger)** | [http://localhost:8000/docs](http://localhost:8000/docs) | Developer / Auditor |
| **Prometheus Metrics** | [http://localhost:8000/metrics](http://localhost:8000/metrics) | Monitoring / Prometheus Scraper |
| **Liveness & Readiness Health Probes** | `http://localhost:8000/health` & `/ready` | Container orchestrator / K8s |

### Default Seeded Users (Development & Demo)

| Email | Password | Role | Clearance Level |
|---|---|---|---|
| `rajesh.sharma@audit.gov.in` | `Auditor@12345` | Auditor | Standard Case Triage & Dossier Access |
| `sunita.deshmukh@audit.gov.in` | `SeniorAuditor@12345` | Senior Auditor | Case Creation, Rescoring, Pipeline Triggers |
| `vikram.rao@gov.in` | `Admin@12345` | Administrator | Security Center, Unmasked PII, User Admin |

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

## 6. Database Backup & Disaster Recovery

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

## 7. CI Pipeline & Quality Assurance

The repository includes a strict GitHub Actions CI workflow (`.github/workflows/ci.yml`):
- **Backend Quality:**
  - `ruff check .` (Python linting)
  - `ruff format --check .` (Formatting hygiene)
  - `mypy backend src` (Static typing across 65 files)
  - `pytest --cov=backend --cov-fail-under=70` (Fail build if backend coverage is < 70%)
- **Frontend Quality:**
  - `npm run lint` (Next.js ESLint)
  - `npx tsc --noEmit` (TypeScript typecheck)
  - `npm run build` (Next.js standalone production build)
- **Container Build Check:** Multi-stage image build testing for `Dockerfile.backend` and `frontend/Dockerfile`.

### Pre-commit Hooks
Install pre-commit hooks locally:
```bash
pip install pre-commit
pre-commit install
```
Enforces Ruff formatting, code hygiene, and secret scanning via Gitleaks before each commit.

---

## 8. Runbook & Operational Procedures

For detailed instructions on deployment, database rollback, zero-downtime maintenance, and disaster recovery, consult the [Production Operations Runbook](docs/runbook.md).