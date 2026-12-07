# 08. Technology Stack & Infrastructure Reference

This document provides a comprehensive breakdown of every language, library, and framework used across the AI Public Procurement Auditor, along with justifications for their selection, dead/unused dependencies, and complete infrastructure and configuration documentation.

---

## 1. Complete Technology Inventory

### Backend, Data Science & Machine Learning (Python 3.11+)

| Technology / Library | Version Specified | Role in System | Justification / Why Chosen | Status |
|----------------------|-------------------|----------------|----------------------------|--------|
| **Python** | `3.11+` | Core programming language for data engineering, ML, and API. | Rich scientific data ecosystem (pandas, scikit-learn), type hinting support, and high-performance async runtime. | Active |
| **FastAPI** | `>=0.110.0` | High-performance asynchronous REST API framework. | Native OpenAPI auto-documentation, strict Pydantic contract validation, high throughput via Starlette. | Active |
| **Uvicorn** | `>=0.28.0` | ASGI web server. | Lightning-fast async event loop (uvloop) powering production FastAPI traffic. | Active |
| **SQLAlchemy** | `==2.0.52` | Python Object Relational Mapper (ORM) and SQL toolkit. | Version 2.0 type-safe syntax, expressive joins, connection pooling, and cross-dialect safety. | Active |
| **psycopg2-binary** | `==2.9.12` | PostgreSQL C-extension database driver. | Industry-standard, rock-solid binary driver for PostgreSQL connection pooling. | Active |
| **Alembic** | `==1.20.0` | Database schema migration engine. | Authoritative version control for database schemas, autogeneration from SQLAlchemy models, rollback safety. | Active |
| **pandas** | `==2.2.3` | High-performance tabular data manipulation. | Vectorized feature extraction, CSV loading, time-series window rolling, and group aggregations. | Active |
| **numpy** | `==2.2.4` | Numerical array operations. | Fast mathematical operations (log transforms, array clipping, matrix stacking, statistical quantiles). | Active |
| **scikit-learn** | `==1.8.0` | Machine learning algorithms. | Provides `IsolationForest` (unsupervised anomaly detection) and `RobustScaler` (IQR-based outlier scaling). | Active |
| **shap** | `==0.50.0` | Explainable AI (XAI) feature attribution. | Game-theoretic `TreeExplainer` decomposes Isolation Forest decision paths into human-interpretable feature impacts. | Active |
| **joblib** | `==1.5.3` | Model persistence & serialization. | Efficient binary disk serialization of scikit-learn tree ensembles and fitted scalers. | Active |
| **pydantic** | `>=2.6.0` | Data validation and parsing. | Fast Rust-backed type validation, serialization, and OpenAPI JSON schema generation. | Active |
| **pydantic-settings**| `>=2.2.0` | Environment configuration management. | Type-safe reading of environment variables from `.env` files with validation and defaults. | Active |
| **PyJWT** | `>=2.8.0` | JSON Web Token (JWT) encoding and verification. | Stateless, cryptographically signed user sessions with HS256 algorithm. | Active |
| **passlib[bcrypt]** | `>=1.7.4` | Password hashing library. | Industry-standard salted bcrypt hashing for user credential security. | Active |
| **pandera** | `==0.34.1` | Statistical schema validation for DataFrames. | Validates raw CSV column types, null tolerances, and value bounds during ETL ingest. | Active |
| **pyyaml** | `==6.0.3` | YAML configuration parser. | Parses `config/pipeline.yaml` for dynamic scoring weights, thresholds, and statutory windows. | Active |
| **prometheus-client**| `>=0.20.0`| Prometheus metrics collector. | Exports HTTP request rates, latency histograms, and memory metrics on `/metrics`. | Active |
| **apscheduler** | `>=3.10.0`| In-process background cron scheduler. | Triggers daily automated data ingestion and batch re-scoring in the background. | Active |
| **pytest** | `==9.1.1` | Automated test runner. | Unit, integration, security, and load test execution. | Active |
| **pytest-cov** | `>=4.1.0` | Test coverage enforcement. | Strict coverage measurement, fails build in CI if backend coverage is under 70%. | Active |
| **ruff** | `>=0.3.0` | Ultra-fast Python linter and formatter. | Replaces flake8, black, and isort with 100x faster Rust-based linting. | Active |
| **mypy** | `>=1.8.0` | Static type checker. | Validates strict typing across `src` and `backend` codebases. | Active |

---

### Frontend (Node.js 20.9+, React 19, Next.js 16)

| Technology / Library | Version Specified | Role in System | Justification / Why Chosen | Status |
|----------------------|-------------------|----------------|----------------------------|--------|
| **Next.js** | `^14.2.24` | React framework with App Router. | Server components, file-system routing, dynamic layout nesting, and fast static optimization. | Active |
| **React & React-DOM**| `^18.3.1` | UI component library. | Modern component lifecycle, React Hooks, and concurrent UI rendering. | Active |
| **TypeScript** | `^5.7.3` | Strongly-typed JavaScript. | End-to-end type safety between frontend data contracts and backend API responses. | Active |
| **TailwindCSS** | `^3.4.17` | Utility-first CSS styling framework. | Rapid styling, consistent design token palettes (slate, emerald, amber, rose, indigo), zero CSS bloat. | Active |
| **Lucide React** | `^0.475.0` | Iconography library. | Consistent, lightweight SVG icons for navigation, status badges, and action buttons. | Active |
| **clsx & tailwind-merge**| `^2.1.1` / `^3.0.2`| Dynamic class combining utility. | Clean conditional class name merging without Tailwind utility conflicts. | Active |
| **jspdf** | `^2.5.2` | Client-side PDF generation. | Generates exportable executive audit summary reports directly from the browser. | Active |
| **@tanstack/react-query**| `^5.104.5`| Async server-state caching. | Query hooks in `frontend/src/api/hooks.ts` and `CaseContext.tsx`. | Active |
| **Playwright** | `^1.64.1` | End-to-end browser test automation. | Multi-browser headless testing simulating auditor workflows (login, review, case creation). | Active |
| **next-intl** | `^3.26.5` | Internationalization library. | Declared in `package.json` but **UNUSED**; project uses native `LanguageContext.tsx` with `translations.ts`. | **Unused / Leftover** |

---

## 2. Infrastructure & Docker Deployment

The application runs as 4 coordinated containerized services defined in [`docker-compose.yml`](file:///c:/MY_DATA/EDI_SEMV/docker-compose.yml):

```
+---------------------------------------------------------------------------------+
|                                 docker-compose                                  |
|                                                                                 |
|  [procurement_db] : postgres:16-alpine (Port 5432)                              |
|       ▲                                                                         |
|       │ (healthy)                                                               |
|  [procurement_pipeline_init] : Dockerfile.backend (One-shot initialization)     |
|       │ 1. alembic upgrade head                                                 |
|       │ 2. python -m src.db.load_postgres                                       |
|       │ 3. python -c "from backend.services.pipeline_job import ..."            |
|       ▼ (completed successfully)                                                |
|  [procurement_backend] : Dockerfile.backend (Port 8000)                         |
|       │ Uvicorn ASGI server + Prometheus /metrics                               |
|       ▼ (healthy)                                                               |
|  [procurement_frontend] : Dockerfile (Port 3000)                                |
|         Next.js App Router UI                                                   |
+---------------------------------------------------------------------------------+
```

### Container Specifications

1. **`db` (`procurement_db`)**:
   - Base image: `postgres:16-alpine`
   - Volume: `pgdata` persisted locally at `/var/lib/postgresql/data`
   - Healthcheck: `pg_isready -U postgres -d procurement_db` every 5 seconds.
2. **`pipeline` (`procurement_pipeline_init`)**:
   - Base image: `Dockerfile.backend` (Python 3.11-slim)
   - Behavior: Runs once (`restart: "no"`) after DB is healthy. Applies migrations, bulk seeds 24,194 tenders and 35,300 awards, trains initial baseline model, and exits cleanly with code 0.
3. **`backend` (`procurement_backend`)**:
   - Base image: `Dockerfile.backend`
   - Command: `uvicorn backend.main:app --host 0.0.0.0 --port 8000`
   - Depends on: `db` (healthy) and `pipeline` (completed successfully).
   - Healthcheck: `curl -f http://localhost:8000/health`.
4. **`frontend` (`procurement_frontend`)**:
   - Base image: Multi-stage Node.js build (`frontend/Dockerfile`).
   - Exposes: Port `3000` mapped to host `3000`.
   - Depends on: `backend` (healthy).

---

## 3. Environment Variables Reference

All runtime configuration parameters are read from `.env` or system environment variables:

| Variable Name | Purpose & Usage | Default / Example Value | Where Used |
|---------------|-----------------|-------------------------|------------|
| `POSTGRES_USER` | PostgreSQL superuser username. | `postgres` | `docker-compose.yml`, `.env` |
| `POSTGRES_PASSWORD`| PostgreSQL superuser password. | `postgres` | `docker-compose.yml`, `.env` |
| `POSTGRES_DB` | Primary database name. | `procurement_db` | `docker-compose.yml`, `.env` |
| `POSTGRES_HOST` | Database host address. | `127.0.0.1` (local) or `db` (Docker) | `backend/core/config.py` |
| `POSTGRES_PORT` | Database port. | `5432` | `backend/core/config.py` |
| `DATABASE_URL` | Canonical SQLAlchemy connection string. | `postgresql://postgres:postgres@localhost:5432/procurement_db` | `alembic.ini`, `backend/db/session.py`, `src/db/` |
| `TEST_DATABASE_URL`| Isolated test database connection string. | `postgresql://postgres:postgres@localhost:5432/procurement_test_db` | `tests/test_database.py` |
| `NEXT_PUBLIC_API_URL`| Target backend URL for browser API requests. | `http://localhost:8000` | `frontend/src/api/client.ts` |
| `LOG_FORMAT` | Application logging format (`json` or `console`). | `json` (production) / `console` (dev) | `backend/core/logging.py` |
| `LOG_LEVEL` | Application logging verbosity (`DEBUG`, `INFO`, `WARNING`, `ERROR`). | `INFO` | `backend/core/logging.py` |
| `SCHEDULER_ENABLED`| Activates background periodic rescoring jobs. | `true` | `backend/core/scheduler.py` |
| `SCHEDULER_INTERVAL_HOURS`| Frequency of background data ingestion/scoring. | `24` (daily) | `backend/core/scheduler.py` |
| `JWT_SECRET_KEY` | Cryptographic secret for signing JWT auth tokens. | `assam-procurement-auditor-secret-key-phase7` | `backend/core/auth.py` |
| `RATE_LIMIT_PER_MINUTE`| Maximum allowed HTTP requests per client IP per minute. | `300` | `backend/core/middleware.py` |
| `RATE_LIMIT_ENABLED`| Toggle to enable/disable rate limiting middleware. | `true` | `backend/core/middleware.py` |
| `CORS_ORIGINS` | Permitted cross-origin hosts (comma-separated JSON list). | `["http://localhost:3000", "http://127.0.0.1:3000"]` | `backend/main.py` |

---

## 4. Continuous Integration (CI) Pipeline

The CI pipeline runs automatically on GitHub Actions on every push or pull request to `main`, `phase-*`, or `develop` branches ([`.github/workflows/ci.yml`](file:///c:/MY_DATA/EDI_SEMV/.github/workflows/ci.yml)):

```
[GitHub Push / Pull Request]
          │
          ├──► Job 1: backend-lint-typecheck-test (Ubuntu + PostgreSQL 16 Service)
          │      1. Setup Python 3.11 with pip caching
          │      2. Ruff lint & format checking (ruff check, ruff format --check)
          │      3. Mypy static type checking (mypy backend src)
          │      4. Pytest with strict coverage gate:
          │         pytest --cov=backend --cov-fail-under=70
          │      5. Upload coverage.xml artifact
          │
          └──► Job 2: frontend-qa (Ubuntu + Node.js 20)
                 1. Setup Node 20 with npm caching
                 2. npm ci (Clean reproducible install)
                 3. ESLint check (npm run lint)
                 4. Next.js production bundle build (npm run build)
                 5. Headless Playwright end-to-end tests (npx playwright test)
                 6. Upload playwright-report artifact
```

---

## 5. Background Scheduled Jobs

Periodic maintenance runs inside the FastAPI process via `AsyncIOScheduler` ([`backend/core/scheduler.py`](file:///c:/MY_DATA/EDI_SEMV/backend/core/scheduler.py)):
- **Job Name**: `daily_procurement_rescore`
- **Interval**: Controlled by `SCHEDULER_INTERVAL_HOURS` (default: every 24 hours).
- **Tasks Performed**:
  1. Checks for newly added tenders in PostgreSQL.
  2. Runs feature engineering and scores unscored records.
  3. Records execution metrics in `pipeline_runs` table.
  4. Emits audit trail log entry upon completion.

---

## 6. Observability & Monitoring

1. **Prometheus Metrics Endpoint** (`/metrics` and `/api/v1/metrics`):
   - `procurement_http_requests_total`: Counter partitioned by HTTP method, endpoint pattern, and status code.
   - `procurement_http_request_duration_seconds`: Histogram measuring response latency percentiles ($p_{50}$, $p_{90}$, $p_{99}$).
2. **Health Probes**:
   - `/health`: Liveness probe for load balancer health checks.
   - `/ready`: Readiness probe verifying live database connectivity.
3. **Structured JSON Logs**:
   In production (`LOG_FORMAT=json`), every log line is serialized with timestamp, severity, logger name, `request_id`, user context, and latency metrics.
