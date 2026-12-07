# 10. Run, Debug & Operations Guide

This document contains exact operational commands to start, stop, reset, seed, and debug the entire application suite—both with Docker Compose and natively on your host machine.

---

## 1. Operating with Docker Compose (Recommended)

Docker Compose provides a fully orchestrated environment containing PostgreSQL 16, automatic database migrations, data seeding, the FastAPI backend, and the Next.js frontend.

### One-Command Full Stack Startup

```bash
docker compose up --build -d
```

### Checking Container Health & Status

```bash
docker compose ps
```

Expected healthy output:
```
NAME                         IMAGE               COMMAND                  SERVICE    STATUS
procurement_db               postgres:16-alpine  "docker-entrypoint.s…"   db         Up (healthy)
procurement_pipeline_init    ...                 "sh -c '\n  echo '==…"   pipeline   Exited (0)
procurement_backend          ...                 "uvicorn backend.mai…"   backend    Up (healthy)
procurement_frontend         ...                 "docker-entrypoint.s…"   frontend   Up (healthy)
```

> **Note**: `procurement_pipeline_init` is designed to run once at startup to apply migrations, seed initial data, and train the baseline model. An exit status of `Exited (0)` is the expected healthy state.

### Stopping the Services

```bash
# Graceful stop
docker compose stop

# Stop and remove containers and internal networks
docker compose down
```

### Complete Factory Reset (Wipe Database & Volumes)

Use this command to completely purge the PostgreSQL data volume and re-run migrations and seeding from a clean slate:

```bash
docker compose down -v
docker compose up --build -d
```

---

## 2. Operating Locally Without Docker (Bare-Metal)

Use this workflow for active day-to-day feature development and rapid code iteration.

### Prerequisites

- **Python**: 3.11 or higher
- **Node.js**: 20.x or higher with npm
- **PostgreSQL**: 16 running locally on port `5432` with user `postgres` and password `postgres`

### Step 1: Python Virtual Environment & Dependencies

```bash
# Create virtual environment
python -m venv venv

# Activate on Windows PowerShell:
.\venv\Scripts\Activate.ps1
# Or on Linux / macOS:
# source venv/bin/activate

# Install all Python backend and ML dependencies
pip install -r requirements.txt
pip install -r requirements-dev.txt   # If developing tests (pytest, ruff, mypy)
```

### Step 2: PostgreSQL Database Setup & Migrations

Ensure PostgreSQL is running locally and the database exists:

```bash
# Create database via psql
psql -U postgres -h 127.0.0.1 -c "CREATE DATABASE procurement_db;"

# Apply all Alembic schema migrations
alembic upgrade head
```

### Step 3: Seed Data & Train Initial Model

```bash
# Seed 24,194 tenders, 35,300 awards, and normalized vendors
python -m src.db.load_postgres

# Run baseline feature extraction and train Isolation Forest model
python -c "from backend.services.pipeline_job import execute_pipeline_job; execute_pipeline_job(trigger_type='manual')"
```

### Step 4: Start the FastAPI Backend Server

```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
- API Base URL: `http://localhost:8000`
- Interactive OpenAPI Swagger Docs: `http://localhost:8000/docs`
- Prometheus Metrics: `http://localhost:8000/metrics`

### Step 5: Start the Next.js Frontend Server

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```
- Web Application UI: `http://localhost:3000`

---

## 3. Reading and Inspecting Logs

### Docker Logs

```bash
# Follow all container logs in real time
docker compose logs -f

# Follow backend logs specifically
docker compose logs -f backend

# View last 100 log lines from database
docker compose logs --tail=100 db
```

### Parsing Structured JSON Backend Logs

In production mode, the backend outputs structured JSON lines. Use PowerShell or `jq` on Linux to extract key fields:

```bash
# Linux / macOS with jq:
docker compose logs backend | jq -r '[.timestamp, .level, .request_id, .message] | @tsv'

# Windows PowerShell:
Get-Content backend.log | ConvertFrom-Json | Select-Object timestamp, level, request_id, message
```

---

## 4. Inspecting the Database Directly

Connect to the PostgreSQL database container or local instance:

```bash
# Via Docker:
docker exec -it procurement_db psql -U postgres -d procurement_db

# Via Local CLI:
psql -U postgres -h 127.0.0.1 -d procurement_db
```

### Essential Diagnostic SQL Queries

```sql
-- 1. Check table row counts across all key tables
SELECT
  'tenders' AS table_name, count(*) AS total_rows FROM tenders
UNION ALL
  SELECT 'contract_awards', count(*) FROM contract_awards
UNION ALL
  SELECT 'normalized_vendors', count(*) FROM normalized_vendors
UNION ALL
  SELECT 'tender_award_matches', count(*) FROM tender_award_matches
UNION ALL
  SELECT 'investigation_cases', count(*) FROM investigation_cases
UNION ALL
  SELECT 'auditor_labels', count(*) FROM auditor_labels;

-- 2. Inspect the top 5 highest risk critical tenders
SELECT
  tender_id,
  title,
  estimated_value,
  risk_score,
  risk_band,
  red_flags
FROM tenders
ORDER BY risk_score DESC
LIMIT 5;

-- 3. Check distribution of auditor ground-truth labels
SELECT
  disposition,
  count(*) AS total_count
FROM auditor_labels
GROUP BY disposition;

-- 4. Verify Alembic migration version
SELECT version_num FROM alembic_version;
```

---

## 5. Calling the API with cURL

All API calls require authentication except `/health`, `/ready`, and public tender queries.

### 1. Authenticate and Obtain JWT Bearer Token

```bash
curl -X POST "http://localhost:8000/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email": "auditor@procurement.gov.in", "password": "AuditorPassword123!"}'
```

Response:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsIn...",
  "token_type": "bearer",
  "user": {
    "email": "auditor@procurement.gov.in",
    "role": "auditor"
  }
}
```

Save token to an environment variable:
```bash
# Windows PowerShell:
$TOKEN = "eyJhbGciOiJIUzI1NiIsIn..."

# Linux / Bash:
export TOKEN="eyJhbGciOiJIUzI1NiIsIn..."
```

### 2. Query High-Risk Critical Tenders

```bash
curl -X GET "http://localhost:8000/api/v1/tenders?risk_band=Critical&page=1&page_size=5" \
  -H "Authorization: Bearer $TOKEN"
```

### 3. Open a Formal Investigation Case

```bash
curl -X POST "http://localhost:8000/api/v1/investigations" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "tender_id": "ocds-k250bf-0001",
    "title": "Suspected Splitting & Single Bidder Pattern",
    "priority": "high",
    "initial_notes": "Contract value sits immediately below 5 Lakh threshold with 2-day bidding window."
  }'
```

### 4. Record an Auditor Verification Label (Feedback Loop)

```bash
curl -X POST "http://localhost:8000/api/v1/labels" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "tender_id": "ocds-k250bf-0001",
    "disposition": "Confirmed Issue",
    "reason": "Vigilance inquiry confirmed restrictive tender specifications."
  }'
```

### 5. Check Ground-Truth Label Counts & Retraining Readiness

```bash
curl -X GET "http://localhost:8000/api/v1/labels/stats" \
  -H "Authorization: Bearer $TOKEN"
```

---

## 6. Troubleshooting Guide

| Symptom / Error Message | Likely Cause | Exact Fix |
|-------------------------|--------------|-----------|
| `bind: address already in use: 5432` or `8000` | Another local PostgreSQL instance or Python process is holding the port. | Find and terminate PID using the port: `Get-NetTCPConnection -LocalPort 5432` followed by `Stop-Process -Id <PID>`. Or change port mapping in `docker-compose.yml` (`5433:5432`). |
| `psycopg2.OperationalError: could not connect to server: Connection refused` | PostgreSQL service is stopped or Docker container failed to launch. | Check container status: `docker compose ps db`. If local, verify service: `Get-Service postgresql*` or start via `pg_ctl start`. |
| `alembic.util.exc.CommandError: Target database is not up to date.` | Migrations were added in a git branch but not yet applied to the active database. | Run: `alembic upgrade head`. |
| `ModuleNotFoundError: No module named 'src'` | Script was invoked as `python src/ml/train.py` instead of a module. | Always invoke scripts with `-m` flag from repository root: `python -m src.ml.train_models`, or set `PYTHONPATH=.`. |
| `HTTP 429 Too Many Requests: Rate limit exceeded` | Client exceeded the 300 requests/minute sliding-window limit. | Wait 60 seconds for sliding window to decay, or raise `RATE_LIMIT_PER_MINUTE=1000` in `.env`. |
| `FileNotFoundError: models/isolation_forest.joblib` | Model bundle has not yet been generated. | Run initial training job: `python -c "from backend.services.pipeline_job import execute_pipeline_job; execute_pipeline_job(trigger_type='manual')"`. |
| Frontend displays `Network Error` or CORS blocked in browser console | Frontend is targeting wrong backend port or `NEXT_PUBLIC_API_URL` is misconfigured. | Verify backend is answering on port 8000: `curl http://localhost:8000/health`. Check `frontend/.env.local` has `NEXT_PUBLIC_API_URL=http://localhost:8000`. |
| Next.js build fails with `Type error: Property 'x' does not exist on type 'TenderDetail'` | Backend schema added a new field that was not mirrored in frontend TypeScript types. | Update `frontend/src/api/types.ts` to match Pydantic schema in `backend/schemas/`. |
| Retraining command exits with code 1: `[RETRAINING REFUSED]` | Database has fewer than 200 ground-truth auditor-verified labels. | This is intentional safety dormancy. The model refuses to train on small sample sizes to prevent overfitting. Collect $\ge 200$ labels before re-running. |
