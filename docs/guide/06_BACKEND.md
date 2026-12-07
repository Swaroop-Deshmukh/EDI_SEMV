# 06. Backend Architecture & API Reference

This document explains the architecture of the FastAPI backend application, the full request lifecycle (including security middleware, JWT authentication, and DPDPA field masking), and provides a complete reference for every endpoint.

---

## 1. Directory Structure

The backend application is located in [`backend/`](file:///c:/MY_DATA/EDI_SEMV/backend):

```
backend/
├── main.py                     # Application factory (create_app), lifespan hooks, middleware registration
├── core/                       # Cross-cutting foundational modules
│   ├── config.py               # Pydantic BaseSettings (DB URL, JWT secrets, CORS, rate limits)
│   ├── auth.py                 # JWT token generation, password hashing (bcrypt), auth dependencies
│   ├── rbac.py                 # Role definitions (RoleEnum), Permission matrix, normalize_role()
│   ├── masking.py              # DPDPA 2023 PII masking (PAN, GSTIN, DIN, email, phone)
│   ├── middleware.py           # OWASP SecurityHeaders, RateLimit (Redis or in-memory), RequestContext (X-Request-ID)
│   ├── metrics.py              # Prometheus metrics collector (HTTP counts, duration histograms)
│   ├── errors.py               # Custom AppException hierarchy and exception handlers
│   ├── logging.py              # Structured JSON/console logger setup
│   └── scheduler.py            # Async background task scheduler
├── db/                         # Database layer
│   ├── models.py               # SQLAlchemy ORM model declarations (11 tables)
│   └── session.py              # Engine factory, scoped SessionLocal, get_db() dependency
├── routers/                    # HTTP presentation layer (FastAPI APIRouters)
│   └── v1/                     # Version 1 endpoints
│       ├── __init__.py         # api_v1_router mounting all sub-routers
│       ├── auth.py             # Login, current user profile, mock SSO
│       ├── audit.py            # System audit logs
│       ├── tenders.py          # Paginated tenders list, single tender retrieval
│       ├── buyers.py           # Procuring entity profiles and spending statistics
│       ├── stats.py            # Global risk metrics and dashboard KPIs
│       ├── investigations.py   # Full investigation lifecycle (create, notes, evidence, status)
│       ├── labels.py           # Auditor ground-truth feedback collection and export
│       ├── scoring.py          # Real-time on-demand model re-scoring
│       ├── pipeline.py         # ETL & rescoring job triggers and execution history
│       ├── network.py          # Graph service for vendor collusion & shared identifier detection
│       └── health.py           # Liveness (/health), readiness (/ready), and /metrics probes
├── schemas/                    # Pydantic request/response data contracts
│   ├── auth.py                 # LoginRequest, TokenResponse
│   ├── common.py               # PaginatedResponse, ErrorResponse
│   ├── tender.py               # TenderSummary, TenderDetail, TenderFilterParams
│   ├── buyer.py                # BuyerSummary, BuyerDetail
│   ├── investigation.py        # CaseCreate, CaseUpdate, CaseNoteCreate, CaseEvidenceCreate
│   ├── label.py                # AuditorLabelCreate, AuditorLabelRead, LabelStatsResponse
│   ├── scoring.py              # ScoreTenderRequest, ScoreTenderResponse
│   ├── pipeline.py             # PipelineRunResponse
│   └── network.py              # NetworkGraphResponse (nodes, edges)
└── services/                   # Business logic and database operations
    ├── auth_service.py         # User credential verification
    ├── tender_service.py       # Tender filtering, pagination, DPDPA masking enforcement
    ├── buyer_service.py        # Entity aggregation queries
    ├── investigation_service.py# Case transitions, audit event creation, note tracking
    ├── label_service.py        # Ground-truth label recording and CSV/JSON export
    ├── scoring_service.py      # Real-time feature calculation and model scoring inference
    ├── network_service.py      # Shared phone/bank/address graph traversal
    ├── audit_service.py        # Immutable audit log writing and query
    └── pipeline_job.py         # Subprocess execution of data loading and training scripts
```

---

## 2. Request Lifecycle

Every inbound HTTP request to the API undergoes a strict 7-phase processing pipeline:

```
[Inbound HTTP Request]
          │
          ▼
1. SecurityHeadersMiddleware (backend/core/middleware.py)
   Enforces OWASP headers: HSTS, X-Frame-Options: DENY, CSP, nosniff
          │
          ▼
2. RateLimitMiddleware (backend/core/middleware.py; Redis via backend/core/rate_limit.py)
   Sliding-window IP check (default: 300 req/min). Returns 429 if exceeded.
          │
          ▼
3. RequestContextMiddleware (backend/core/middleware.py)
   Injects/generates X-Request-ID, starts high-precision latency timer.
          │
          ▼
4. Authentication & RBAC Dependency (backend/core/auth.py & rbac.py)
   Parses `Authorization: Bearer <JWT>`, decodes role, validates permissions.
   Fallback to `RoleEnum.PUBLIC` if no token provided on public endpoints.
          │
          ▼
5. Pydantic Request Validation (backend/schemas/)
   Validates query parameters or JSON body types and constraints. Returns 422 if invalid.
          │
          ▼
6. Service & Database Layer (backend/services/ & db/session.py)
   Executes query within SQLAlchemy `db: Session`.
   Writes to `audit_logs` if state is mutated.
          │
          ▼
7. DPDPA Field Masking & Metrics Emission (backend/core/masking.py & metrics.py)
   Redacts PAN, GSTIN, DIN, emails, and phones based on user role.
   Observes request duration in Prometheus histogram.
          │
          ▼
[Outbound HTTP Response with X-Request-ID and X-Process-Time headers]
```

---

## 3. Security, Authentication & Governance

### A. JWT Authentication (`backend/core/auth.py`)

- **Algorithm**: `HS256` symmetric signing.
- **Expiration**: 12 hours (`ACCESS_TOKEN_EXPIRE_MINUTES = 720`).
- **Token Payload**: Contains `sub` (user email), `role` (user role string), and `exp`.
- **Password Hashing**: `passlib.context.CryptContext(schemes=["bcrypt"])`.
- **Default Seed Users**:
  - `admin@procurement.gov.in` (`administrator`) - Password: `AdminPassword123!`
  - `senior.auditor@procurement.gov.in` (`senior_auditor`) - Password: `SeniorAuditor123!`
  - `auditor@procurement.gov.in` (`auditor`) - Password: `AuditorPassword123!`

### B. Role-Based Access Control (`backend/core/rbac.py`)

The platform defines 4 hierarchical roles:

| Role Name | Scope & Authority | Key Allowed Permissions |
|-----------|-------------------|-------------------------|
| `administrator` | Full system control & compliance oversight | Everything + `audit_log:read`, `users:manage`, `system:settings` |
| `senior_auditor` | Supervisory human-in-the-loop auditor | All auditor permissions + `investigations:escalate`, `investigations:close`, `tenders:score` |
| `auditor` | Primary field investigator | `tenders:read`, `buyers:read`, `stats:read`, `investigations:create`, `investigations:note`, `investigations:evidence` |
| `public` | Anonymous citizen transparency | `tenders:read` (with strict field-level PII redaction) |

### C. DPDPA 2023 Field Masking (`backend/core/masking.py`)

Under India's Digital Personal Data Protection Act (DPDPA) 2023, personal data must be minimized. Masking is applied recursively on responses:

| Identifier | Raw Format | Public Redaction | Auditor View | Senior Auditor / Admin |
|------------|------------|------------------|--------------|------------------------|
| **PAN** | `ABCDE1234F` | `AB******4F` | `AB******4F` | `ABCDE1234F` (Full) |
| **GSTIN** | `18AAACH2702H1Z1`| `18***********Z1`| `18AAACH2702H1Z1` | `18AAACH2702H1Z1` (Full) |
| **DIN** | `01234567` | `******67` | `******67` | `01234567` (Full) |
| **Email** | `john.doe@assam.gov.in` | `j*****e@assam.gov.in` | `j*****e@assam.gov.in` | `john.doe@assam.gov.in` |
| **Phone** | `+91 9876543210` | `+91 ********10` | `+91 ********10` | `+91 9876543210` |

### D. Audit Logging (`backend/services/audit_service.py`)

Every security-relevant action (login, case creation, status transition, note addition, model re-scoring, manual labeling) writes an immutable record to the `audit_logs` table:
- Recorded attributes: `user_email`, `action`, `entity_type`, `entity_id`, `details` (JSON payload before/after diff), `ip_address`, and UTC timestamp `created_at`.
- Accessible exclusively by `senior_auditor` and `administrator` roles via `/api/v1/audit-log`.

---

## 4. Complete API Endpoint Reference

The backend exposes 32 active routes across 11 modules:

### System & Health Probes

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/health`<br>`/api/v1/health` | Public | Liveness probe returning status `ok` and uptime. | None | `{"status": "ok", "app": "...", "version": "..."}` | [`routers/v1/health.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/health.py) |
| `GET` | `/ready`<br>`/api/v1/ready` | Public | Readiness probe checking database connectivity. | None | `{"status": "ready", "database": "connected"}` | [`routers/v1/health.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/health.py) |
| `GET` | `/metrics`<br>`/api/v1/metrics` | Public | Prometheus exposition format metrics. | None | Prometheus raw text exposition | [`main.py`](file:///c:/MY_DATA/EDI_SEMV/backend/main.py) |

### Authentication & Identity

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `POST` | `/api/v1/auth/login` | Public | Authenticates user credentials and issues JWT token. | `{"email": "...", "password": "..."}` | `{"access_token": "...", "token_type": "bearer", "user": {...}}` | [`routers/v1/auth.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/auth.py) |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns currently authenticated user profile and active permissions. | None (Bearer header) | `{"email": "...", "role": "...", "permissions": [...]}` | [`routers/v1/auth.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/auth.py) |
| `GET` | `/api/v1/auth/roles` | Public | Lists all available system roles and description. | None | `[{"role": "administrator", ...}, ...]` | [`routers/v1/auth.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/auth.py) |
| `POST` | `/api/v1/auth/sso/callback` | Public | Mock Single Sign-On (SSO) OAuth callback handler. | `{"code": "...", "state": "..."}` | `{"access_token": "...", ...}` | [`routers/v1/auth.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/auth.py) |

### Tenders & Risk Scores

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/api/v1/tenders` | Public (Masked) / Auditor+ | Paginated search of tenders with multi-factor filtering (risk band, buyer, category, date range). | Query params: `page`, `page_size`, `risk_band`, `buyer_id`, `category`, `search` | `PaginatedResponse[TenderSummary]` | [`routers/v1/tenders.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/tenders.py) |
| `GET` | `/api/v1/tenders/{tender_id}` | Public (Masked) / Auditor+ | Complete tender details: risk breakdown, SHAP drivers, auditor rationale, items, milestones, awards. | Path: `tender_id` (string/UUID) | `TenderDetail` | [`routers/v1/tenders.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/tenders.py) |

### Procuring Entities (Buyers)

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/api/v1/buyers` | Auditor+ | Paginated list of purchasing departments with tender counts, total spent, and average risk score. | Query params: `page`, `page_size`, `min_risk` | `PaginatedResponse[BuyerSummary]` | [`routers/v1/buyers.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/buyers.py) |
| `GET` | `/api/v1/buyers/{buyer_id}` | Auditor+ | Detailed profile for an entity including category breakdown, historical spend, and high-risk tenders. | Path: `buyer_id` (string) | `BuyerDetail` | [`routers/v1/buyers.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/buyers.py) |

### Statistics & Dashboard

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/api/v1/stats/overview` | Auditor+ | Aggregate dashboard metrics: total tenders, total spend (INR), risk band distributions, top red flags. | None | `{"total_tenders": 24194, "risk_distribution": {...}, ...}` | [`routers/v1/stats.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/stats.py) |

### Investigation Workflow

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/api/v1/investigations` | Auditor+ | Lists all active and closed investigation cases with optional status filtering. | Query params: `status`, `assigned_to` | `List[InvestigationCase]` | [`routers/v1/investigations.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py) |
| `POST` | `/api/v1/investigations` | Auditor+ | Opens a new investigation case linked to a specific tender. | `{"tender_id": "...", "title": "...", "priority": "high", "initial_notes": "..."}` | `InvestigationCase` | [`routers/v1/investigations.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py) |
| `GET` | `/api/v1/investigations/{id}` | Auditor+ | Retrieves full case file including chronological notes and uploaded evidence records. | Path: `investigation_id` (UUID) | `InvestigationDetail` | [`routers/v1/investigations.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py) |
| `PATCH` | `/api/v1/investigations/{id}` | Senior Auditor+ (for status changes) | Updates case metadata or transitions lifecycle status (`open` -> `in_review` -> `escalated` -> `closed`). | `{"status": "escalated", "assigned_to": "..."}` | `InvestigationCase` | [`routers/v1/investigations.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py) |
| `POST` | `/api/v1/investigations/{id}/notes` | Auditor+ | Appends an immutable note to the case timeline. | `{"note_text": "..."}` | `CaseNoteRead` | [`routers/v1/investigations.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py) |
| `POST` | `/api/v1/investigations/{id}/evidence` | Auditor+ | Records a piece of documentary evidence linked to a case. | `{"evidence_type": "...", "uri": "...", "description": "..."}` | `CaseEvidenceRead` | [`routers/v1/investigations.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py) |

### Auditor Dispositions & Labels (Phase 10)

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `POST` | `/api/v1/labels` | Auditor+ | Records auditor review disposition (`Confirmed Issue`, `False Positive`, `Needs Info`). | `{"tender_id": "...", "disposition": "...", "reason": "..."}` | `AuditorLabelRead` | [`routers/v1/labels.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/labels.py) |
| `GET` | `/api/v1/labels` | Auditor+ | Lists recent auditor review labels. | Query params: `tender_id`, `disposition`, `limit` | `List[AuditorLabelRead]` | [`routers/v1/labels.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/labels.py) |
| `GET` | `/api/v1/labels/stats` | Auditor+ | Summary counts of ground truth dispositions and retraining readiness status. | None | `{"total_labels": 10, "is_retraining_ready": false, ...}` | [`routers/v1/labels.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/labels.py) |
| `GET` | `/api/v1/labels/export`<br>`/labels/export` | Auditor+ | Exports auditor labels in JSON or CSV format for external analysis. | Query params: `format` (`json` or `csv`), `disposition` | File download (CSV) or JSON array | [`routers/v1/labels.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/labels.py) |

### Network Graph (Phase 9)

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/api/v1/network` | Auditor+ | Retrieves graph nodes (vendors, tenders, phones, bank accounts) and relationship edges for collusion exploration. | Query params: `vendor_id`, `tender_id`, `max_depth` | `{"nodes": [...], "edges": [...]}` | [`routers/v1/network.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/network.py) |

### Machine Learning & Pipeline Management

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `POST` | `/api/v1/scoring/score` | Senior Auditor+ | Executes on-demand real-time re-scoring for a given tender or manual feature payload. | `{"tender_id": "..."}` or custom features | `{"risk_score": 82.5, "risk_band": "Critical", ...}` | [`routers/v1/scoring.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/scoring.py) |
| `POST` | `/api/v1/pipeline/run` | Senior Auditor+ | Triggers asynchronous background ETL ingestion or batch scoring pipeline run. | `{"job_type": "full_rescore"}` | `{"job_id": "...", "status": "started"}` | [`routers/v1/pipeline.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/pipeline.py) |
| `GET` | `/api/v1/pipeline/runs` | Senior Auditor+ | Returns execution history and status of background pipeline runs. | None | `List[PipelineRunResponse]` | [`routers/v1/pipeline.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/pipeline.py) |

### System Audit Trail

| Method | Path | Role Required | Description | Request Shape | Response Shape | Source File |
|--------|------|---------------|-------------|---------------|----------------|-------------|
| `GET` | `/api/v1/audit-log` | Senior Auditor / Admin | Paginated audit trail of all administrative and investigation events. | Query params: `page`, `page_size`, `action`, `user_email` | `PaginatedResponse[AuditLogRead]` | [`routers/v1/audit.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/audit.py) |
