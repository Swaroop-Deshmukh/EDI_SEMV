# Production Operations Runbook

**System:** AI Public Procurement Auditor (`EDI_SEMV`)  
**Version:** 1.0.0 (Phase 8 Production Operations)  
**Classification:** Restricted / State Forensic Accounting & Audit Telemetry  

---

## 1. System Overview & Architecture

The AI Public Procurement Auditor is an anomaly detection and audit triage platform for public procurement tenders. It runs as four containerized services managed by Docker Compose:

1. **`db` (PostgreSQL 16 Alpine):** Primary relational store with tables for tenders, buyers, items, milestones, scores, investigations, evidence, audit logs, and pipeline runs.
2. **`pipeline` (One-shot Ingestion & Rescoring Service):** Runs database migrations (`alembic upgrade head`), loads OCDS datasets, and runs the initial baseline ML scoring. Completes successfully and exits (`restart: "no"`).
3. **`backend` (FastAPI + APScheduler):** RESTful API with Prometheus telemetry (`/metrics`), structured JSON logging, role-based access control (RBAC), and scheduled periodic ingestion & rescoring.
4. **`frontend` (Next.js 14 Production Container):** SSR/SPA dashboard displaying executive KPIs, high-risk tender triage tables, SHAP feature attributions, and investigation dossiers.

```
                              +-----------------------+
                              |   Browser / Auditor   |
                              +-----------+-----------+
                                          |
                                          v (Port 3000)
                              +-----------------------+
                              |   Next.js Frontend    |
                              |   (node:20-alpine)    |
                              +-----------+-----------+
                                          | (Reverse Proxy / API)
                                          v (Port 8000)
       +------------------------------------------------------------------+
       |                         FastAPI Backend                          |
       |                        (python:3.11-slim)                        |
       |  +--------------------+  +-------------------+  +-------------+  |
       |  |  APScheduler Beat  |  |  Prometheus Reg   |  | DPDPA Mask  |  |
       |  |  (Recurring Jobs)  |  |  (/metrics)       |  | Middleware  |  |
       |  +--------------------+  +-------------------+  +-------------+  |
       +----------------------------------+-------------------------------+
                                          |
                                          | (PostgreSQL TCP 5432)
                                          v
       +------------------------------------------------------------------+
       |                     PostgreSQL 16 Database                       |
       |  - tenders            - buyers            - tender_scores        |
       |  - audit_log          - investigations    - pipeline_runs        |
       +------------------------------------------------------------------+
                                          ^
                                          | One-shot DB Seed / Migration
                              +-----------+-----------+
                              |   One-Shot Pipeline   |
                              |   (Alembic + ML Init) |
                              +-----------------------+
```

---

## 2. One-Command Clean Deployment

### 2.1 First-Time Clean Boot
On any host with Docker and Docker Compose installed:

```bash
# 1. Clone repository
git clone https://github.com/Swaroop-Deshmukh/EDI_SEMV.git
cd EDI_SEMV

# 2. Configure environment from template
cp .env.example .env

# 3. Boot container cluster
docker compose up --build -d
```

### 2.2 Verifying Service Health
Check running containers and health checks:
```bash
docker compose ps
```

Expected output:
```
NAME                    IMAGE               COMMAND                  SERVICE    STATUS
edi_semv_db             postgres:16-alpine  "docker-entrypoint.s…"   db         Up (healthy)
edi_semv_pipeline       edi-semv-backend    "sh -c 'alembic upgr…"   pipeline   Exited (0)
edi_semv_backend        edi-semv-backend    "sh -c 'uvicorn back…"   backend    Up (healthy)
edi_semv_frontend       edi-semv-frontend   "node server.js"         frontend   Up (healthy)
```

Verify service endpoints:
- **Frontend Dashboard:** [http://localhost:3000](http://localhost:3000)
- **API Documentation (Swagger):** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Liveness Probe:** `curl http://localhost:8000/health`
- **Readiness Probe:** `curl http://localhost:8000/health/ready`
- **Prometheus Metrics:** `curl http://localhost:8000/metrics`

---

## 3. Scheduled & On-Demand Rescoring

### 3.1 Background Scheduler (APScheduler)
The backend runs an integrated APScheduler background worker configured in `backend/core/scheduler.py`:
- **Default Frequency:** Every 6 hours (`SCHEDULER_INTERVAL_HOURS=6`).
- **Telemetry Recorded:** Start time, completion time, duration, rows ingested, models scored, anomalies flagged.
- **Persistence:** Each run is saved to the `pipeline_runs` table in PostgreSQL.

### 3.2 Triggering an On-Demand Pipeline Run
Senior Auditors or Administrators can initiate an immediate pipeline recalculation:

#### Via REST API:
```bash
curl -X POST http://localhost:8000/api/v1/pipeline/run \
  -H "Authorization: Bearer <SENIOR_AUDITOR_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"trigger_type": "manual"}'
```

#### Via Docker Exec:
```bash
docker compose exec backend python -c "
from backend.services.pipeline_job import execute_pipeline_job
res = execute_pipeline_job(trigger_type='manual_cli')
print(f'Run finished: status={res.status}, duration={res.duration_seconds:.2f}s, scored={res.records_scored}')
"
```

### 3.3 Inspecting Pipeline Run History
```bash
curl -X GET "http://localhost:8000/api/v1/pipeline/runs?page=1&page_size=10" \
  -H "Authorization: Bearer <SENIOR_AUDITOR_JWT_TOKEN>"
```

---

## 4. Monitoring & Telemetry

### 4.1 Prometheus Metrics (`/metrics`)
The application exports metrics compliant with the Prometheus exposition format at `/metrics`:

| Metric Name | Type | Description |
|---|---|---|
| `procurement_http_requests_total` | Counter | Total requests labeled by method, endpoint, and status |
| `procurement_http_request_duration_seconds` | Histogram | Latency distribution with latency buckets (5ms–10s) |
| `procurement_tenders_total` | Gauge | Total volume of active tenders loaded in the database |
| `procurement_high_risk_tenders_total` | Gauge | Total tenders classified as High or Critical risk |
| `procurement_active_investigations_total` | Gauge | Open or escalated investigation cases |
| `procurement_pipeline_runs_total` | Counter | Executions labeled by trigger (`scheduled`/`manual`) and status |
| `procurement_pipeline_last_run_duration_seconds` | Gauge | Elapsed runtime of the latest pipeline execution |
| `procurement_pipeline_last_run_records_scored` | Gauge | Notices scored during the most recent pipeline cycle |

### 4.2 Structured JSON Logging
Enable production JSON formatting by setting `LOG_FORMAT=json` in `.env`:
```json
{
  "timestamp": "2026-10-21T10:15:30.123456Z",
  "level": "INFO",
  "logger": "pipeline_job",
  "message": "Completed pipeline execution successfully in 1.45 seconds.",
  "module": "pipeline_job",
  "lineno": 115
}
```

---

## 5. Backup & Disaster Recovery

### 5.1 Automated PostgreSQL Database Backup
Backup scripts are available in Python (cross-platform), Bash, and Windows Batch:

```bash
# Cross-platform Python script (saves to backups/procurement_backup_YYYYMMDD_HHMMSS.sql.gz)
python scripts/backup_db.py

# Or via Shell script
./scripts/backup_db.sh

# Or via Docker Compose
docker compose exec db pg_dump -U postgres -d procurement | gzip > backups/backup_$(date +%Y%m%d_%H%M%S).sql.gz
```

### 5.2 Restoring from Backup
```bash
# Cross-platform Python restore script
python scripts/restore_db.py backups/procurement_backup_20261021_082904.sql.gz

# Or via Shell script
./scripts/restore_db.sh backups/procurement_backup_20261021_082904.sql.gz
```

---

## 6. Rollback Procedures

### 6.1 Rolling Back Application Images
If a newly deployed container version exhibits regressions:

```bash
# 1. Stop current containers
docker compose down

# 2. Revert Git commit to previous stable release
git checkout <PREVIOUS_STABLE_COMMIT_OR_TAG>

# 3. Rebuild and launch previous stable version
docker compose up --build -d
```

### 6.2 Rolling Back Database Migrations
If an Alembic migration fails or needs to be rolled back:

```bash
# Check current migration revision
docker compose exec backend alembic current

# Downgrade by 1 revision
docker compose exec backend alembic downgrade -1

# Or downgrade to specific revision
docker compose exec backend alembic downgrade <REVISION_ID>
```

---

## 7. Troubleshooting & Diagnostics

### Container Fails to Start
```bash
# Check logs of specific service
docker compose logs backend --tail 100 -f
docker compose logs db --tail 100 -f
docker compose logs frontend --tail 100 -f
```

### Database Connection Refused
1. Check if the database container is healthy:
   ```bash
   docker compose ps db
   ```
2. Verify credentials in `.env` match `docker-compose.yml`.
3. Check `DATABASE_URL` format:
   `postgresql://postgres:postgrespassword@db:5432/procurement`

### Re-seeding Initial Data
If database tables need a fresh clean seed from raw OCDS CSVs:
```bash
docker compose run --rm pipeline sh -c "python -m alembic upgrade head && python -m src.db.load_postgres && python -m src.pipeline"
```
