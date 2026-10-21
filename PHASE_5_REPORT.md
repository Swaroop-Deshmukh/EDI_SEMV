# Phase 5 Implementation Report: FastAPI Backend Service

**Repository:** AI Public Procurement Auditor (`EDI_SEMV`)  
**Branch:** `phase-5-fastapi-service`  
**Date:** 2026-10-21  
**Status:** COMPLETE (All Acceptance Criteria Verified)

---

## 1. Executive Summary

Phase 5 delivered the complete production-grade backend service for the AI Public Procurement Auditor, implemented with **FastAPI**, **SQLAlchemy 2.x**, and **Pydantic v2**.

All endpoints are versioned under `/api/v1`, fully paginated, sortable, and multi-factor filterable. The system incorporates full-text search (PostgreSQL tsvector GIN index), trigram fuzzy search (`pg_trgm`), auditor case management with automated immutable audit logging, and a real-time single tender scoring service that evaluates notices against the trained Isolation Forest model and computes composite risk bands and top SHAP feature drivers.

Measured performance on the full **34,232-tender dataset** demonstrated query execution times between **1.07 ms and 65.58 ms**, well below the **300 ms acceptance threshold**. All 22 new API tests pass with 100% success alongside the existing 48 test suite cases (70 tests passing repository-wide).

---

## 2. Architecture & Directory Layout (Task 1)

The backend service was architected in `backend/` following a strict separation of concerns:

```
backend/
├── core/
│   ├── config.py         # Pydantic BaseSettings, env variables, CORS, rate limits
│   ├── errors.py         # Uniform error format, custom domain exceptions & handlers
│   ├── logging.py        # Structured logger with millisecond latency reporting
│   └── middleware.py     # X-Request-ID, X-Process-Time, sliding-window rate limiting
├── db/
│   ├── session.py        # SQLAlchemy 2.x engine, connection pool, get_db dependency
│   └── models.py         # Declarative models matching PostgreSQL 18 schema
├── schemas/
│   ├── common.py         # Generic PaginatedResponse[T], PaginationParams, ErrorResponse
│   ├── tender.py         # TenderListItem, TenderDetail, filter parameters, sub-schemas
│   ├── buyer.py          # BuyerListItem, BuyerDetail, aggregate risk statistics
│   ├── stats.py          # OverviewKPIs, RiskBandCount, MonthlyTrendItem
│   ├── investigation.py  # Case management, notes, evidence metadata, status enums
│   └── scoring.py        # Single tender scoring request and response contracts
├── services/
│   ├── tender_service.py # List queries, FTS, multi-filters, detail with related items
│   ├── buyer_service.py  # Entity aggregations, portfolio risk distributions
│   ├── stats_service.py  # System-wide KPI aggregations and fiscal year trends
│   ├── investigation_service.py # Case CRUD, notes, evidence, immutable audit trail
│   └── scoring_service.py       # Single notice scoring with Isolation Forest & SHAP
├── routers/
│   └── v1/
│       ├── health.py     # Liveness (/health) and database readiness (/ready)
│       ├── tenders.py    # GET /api/v1/tenders, GET /api/v1/tenders/{id}
│       ├── buyers.py     # GET /api/v1/buyers, GET /api/v1/buyers/{id}
│       ├── stats.py      # GET /api/v1/stats/overview
│       ├── investigations.py # Case CRUD, notes, evidence metadata
│       └── scoring.py    # POST /api/v1/scoring/score
└── main.py               # FastAPI application factory, lifespan, CORS, middleware
```

---

## 3. Endpoints & Features (Task 2 & 3)

### Tenders API
- **`GET /api/v1/tenders`**: Returns paginated `TenderListItem` objects.
  - **Filters:** `buyer` (name partial match), `buyer_id` (UUID), `category` (`Goods`, `Services`, `Works`), `risk_band` (`Low`, `Medium`, `High`, `Critical`), `stage`, `date_from`, `date_to`, `min_value`, `max_value`, and `search` (Postgres FTS).
  - **Sorting:** `sort_by` (`risk_score`, `date_published`, `estimated_value`, `title`), `sort_order` (`asc`, `desc`).
  - **Pagination:** `page` (default 1), `page_size` (default 20, max 100).
- **`GET /api/v1/tenders/{tender_id}`**: Retrieves comprehensive details including line items (`items`), milestones (`tender_milestones`), composite risk score breakdown, and top 3 ranked SHAP explanation drivers.

### Procuring Entities (Buyers) API
- **`GET /api/v1/buyers`**: Paginated list of 101 procuring entities enriched with computed portfolio risk metrics:
  - `total_tenders`, `total_estimated_value`, `avg_risk_score`, `high_risk_tenders` (High + Critical), `critical_risk_tenders`.
  - Supports prefix/fuzzy search via `search` query parameter.
- **`GET /api/v1/buyers/{buyer_id}`**: Detailed profile including full breakdown of tenders across calibrated risk bands and procurement lifecycle stages.

### Portfolio Overview & KPIs API
- **`GET /api/v1/stats/overview`**: Portfolio analytics:
  - KPIs: Total tenders (34,232), total volume (₹1.02 Trillion), flagged notices count, high risk count (117), critical risk count (1), average risk score.
  - Risk distribution: Exact counts and percentages for Low, Medium, High, Critical bands.
  - Historical trends: Time-series aggregations grouped by fiscal year.

### Auditor Investigation Case Management API
- **`POST /api/v1/investigations`**: Create new investigation case for a flagged tender. Action is automatically recorded in `audit_log`.
- **`GET /api/v1/investigations`**: List cases with filters by `status`, `priority`, or `tender_id`.
- **`GET /api/v1/investigations/{id}`**: Case details with attached notes and evidence history.
- **`PATCH /api/v1/investigations/{id}`**: Transition status (`Open` $\rightarrow$ `Under Review` $\rightarrow$ `Escalated` $\rightarrow$ `Closed`). Action and status delta logged to `audit_log`.
- **`POST /api/v1/investigations/{id}/notes`**: Attach auditor note. Action logged to `audit_log`.
- **`POST /api/v1/investigations/{id}/evidence`**: Record forensic evidence document metadata. Action logged to `audit_log`.

### Single Tender Real-time Scoring Service (Task 5)
- **`POST /api/v1/scoring/score`**:
  - Accepts notice attributes: `estimated_value`, `submission_window_days`, `number_of_tenderers`, `duration_days`, `date_inversion_flag`, `is_published_weekend`, `category`, `procurement_method`.
  - Derives the 18 model features, applies RobustScaler, and evaluates decision function via `models/isolation_forest.joblib`.
  - Computes composite risk score (0-100) combining ML anomaly score, procedural rules, timing heuristics, and forensic metrics.
  - Maps calibrated risk band (`Low`, `Medium`, `High`, `Critical`).
  - Computes exact SHAP attributions via cached `TreeExplainer` and outputs plain-language explanation and top 3 drivers.

### Cross-Cutting Middleware & Standards
- **Request IDs:** Every request receives or generates a unique `X-Request-ID` attached to response headers and log context.
- **Process Latency:** `X-Process-Time` measured and returned on all HTTP responses.
- **Uniform Error Format:** All 4xx and 5xx responses strictly adhere to:
  ```json
  {
    "error": {
      "code": "NOT_FOUND",
      "message": "Resource not found",
      "details": null,
      "request_id": "req-9a78b812ad32"
    }
  }
  ```
- **CORS:** Configured from `backend.core.config.Settings`.
- **Rate Limiting:** Sliding-window rate limiting middleware (300 requests/minute per client IP) returning `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers.

---

## 4. Query Performance & EXPLAIN Benchmarks

Tested on the full PostgreSQL dataset of **34,232 tenders, 101 buyers, and 102,696 score drivers**.

| Query Type | Query Parameters / Scenario | Average Latency | Min Latency | EXPLAIN Plan Node | Status (< 300 ms) |
| :--- | :--- | :---: | :---: | :--- | :---: |
| **Default Tenders List** | Order by `risk_score DESC`, Top 20 | **65.58 ms** | 41.78 ms | `Gather Merge` + `Sort` | **PASS** |
| **Multi-Filter Tenders** | Works + High Risk + Min Value ₹1 Cr | **1.07 ms** | 0.63 ms | `Top-N Heapsort` | **PASS** |
| **Full-Text Search** | FTS on "Hospital Medical" | **2.51 ms** | 1.22 ms | `Bitmap Index Scan on idx_tenders_fts` | **PASS** |
| **Buyers Aggregation** | 101 buyers with portfolio risk stats | **37.03 ms** | 35.62 ms | `HashAggregate` + `Sort` | **PASS** |
| **Stats Overview** | System KPIs across 34k records | **28.20 ms** | 25.73 ms | `Hash Right Join` + `Aggregate` | **PASS** |

### EXPLAIN ANALYZE Execution Plans of Key Queries

#### 1. Default Tenders List (Order by `risk_score DESC`):
```
Limit  (cost=13222.83..13225.16 rows=20 width=171) (actual time=40.103..41.149 rows=20.00 loops=1)
  Buffers: shared hit=6021 read=5300
  ->  Gather Merge  (cost=13222.83..17209.60 rows=34231 width=171) (actual time=40.102..41.146 rows=20.00 loops=1)
        Workers Planned: 2
        Workers Launched: 2
```

#### 2. Full-Text Search ("Hospital Medical"):
```
Limit  (cost=249.79..249.84 rows=18 width=171) (actual time=0.816..0.819 rows=20.00 loops=1)
  Buffers: shared hit=1545
  ->  Sort  (cost=249.79..249.84 rows=18 width=171) (actual time=0.815..0.818 rows=20.00 loops=1)
        Sort Key: s.risk_score DESC NULLS LAST
        Sort Method: top-N heapsort  Memory: 34kB
        ->  Bitmap Heap Scan on tenders t (cost=21.53..248.80 rows=18) (actual time=0.180..0.760 rows=18)
              Recheck Cond: to_tsvector(...) @@ plainto_tsquery('english', 'Hospital Medical')
              ->  Bitmap Index Scan on idx_tenders_fts (cost=0.00..21.53 rows=18)
```

---

## 5. OpenAPI Specification Export (Task 4)

The auto-generated OpenAPI v3 schema was exported directly to [`docs/openapi.json`](file:///c:/MY_DATA/EDI_SEMV/docs/openapi.json):
- Covers all 14 endpoint routes and sub-paths.
- Fully typed request bodies and responses with Pydantic v2 schemas.
- Interactive documentation accessible locally at `/docs` (Swagger UI) and `/redoc` (ReDoc).

---

## 6. Test Suite Results

Ran test suite via `pytest`:
- **API Test Suite ([`tests/test_api.py`](file:///c:/MY_DATA/EDI_SEMV/tests/test_api.py)):** 22 passed in 5.10s.
  - `test_health_probe`: PASS
  - `test_readiness_probe`: PASS
  - `test_api_v1_health_routes`: PASS
  - `test_tenders_default_list`: PASS
  - `test_tenders_pagination_edges`: PASS
  - `test_tenders_filter_category`: PASS
  - `test_tenders_filter_risk_band`: PASS
  - `test_tenders_filter_value_range`: PASS
  - `test_tenders_full_text_search`: PASS
  - `test_tenders_sorting`: PASS
  - `test_tender_detail_valid`: PASS
  - `test_tender_detail_not_found`: PASS (verifies 404 + uniform error JSON)
  - `test_tender_detail_invalid_uuid`: PASS (verifies 422 validation error)
  - `test_buyers_list_and_stats`: PASS
  - `test_buyers_search`: PASS
  - `test_buyer_detail_valid`: PASS
  - `test_buyer_detail_not_found`: PASS
  - `test_stats_overview`: PASS
  - `test_investigation_lifecycle_and_audit`: PASS (verifies 4 immutable audit log entries)
  - `test_investigation_create_invalid_tender`: PASS
  - `test_scoring_high_risk_notice`: PASS (verifies single-tender inference, SHAP drivers, and High band)
  - `test_scoring_low_risk_notice`: PASS (verifies Low band)
- **Repository Regression Suite:** All **70 tests passing** (63 pipeline/api unit tests + 7 database integration tests).

---

## 7. Files Touched & Created

| File | Status | Description |
| :--- | :--- | :--- |
| `backend/core/config.py` | Created | BaseSettings with database, CORS, and rate limiting configurations. |
| `backend/core/errors.py` | Created | Custom exception classes and handlers for consistent error schema. |
| `backend/core/logging.py` | Created | Structured logging format with latency tracking. |
| `backend/core/middleware.py` | Created | Request IDs, process time header, and rate limiting middleware. |
| `backend/db/session.py` | Created | SQLAlchemy 2.x engine and `get_db` session dependency. |
| `backend/db/models.py` | Created | Declarative ORM models for all database tables and relationships. |
| `backend/schemas/common.py` | Created | PaginatedResponse, PaginationParams, and ErrorResponse models. |
| `backend/schemas/tender.py` | Created | Tender listing and detail schemas. |
| `backend/schemas/buyer.py` | Created | Buyer listing, stats, and detail schemas. |
| `backend/schemas/stats.py` | Created | Portfolio KPIs, risk band distribution, and trend schemas. |
| `backend/schemas/investigation.py` | Created | Case management, notes, and evidence metadata schemas. |
| `backend/schemas/scoring.py` | Created | Single tender scoring request and response schemas. |
| `backend/services/tender_service.py` | Created | Query service with FTS and multi-dimensional filters. |
| `backend/services/buyer_service.py` | Created | Buyer aggregation and profile service. |
| `backend/services/stats_service.py` | Created | System-wide statistics and trend calculation service. |
| `backend/services/investigation_service.py` | Created | Case CRUD with immutable audit log recording. |
| `backend/services/scoring_service.py` | Created | Real-time single tender scoring with Isolation Forest and SHAP. |
| `backend/routers/v1/health.py` | Created | Liveness and readiness probe routes. |
| `backend/routers/v1/tenders.py` | Created | Tenders list and detail routes. |
| `backend/routers/v1/buyers.py` | Created | Buyers list and detail routes. |
| `backend/routers/v1/stats.py` | Created | Stats overview route. |
| `backend/routers/v1/investigations.py` | Created | Investigation workflow routes. |
| `backend/routers/v1/scoring.py` | Created | Single tender scoring route. |
| `backend/main.py` | Created | FastAPI application factory, lifespan, and schema export. |
| `docs/openapi.json` | Created | Exported OpenAPI v3 JSON specification. |
| `tests/test_api.py` | Created | 22 comprehensive integration test cases for all endpoints. |
| `PHASE_5_REPORT.md` | Created | Comprehensive Phase 5 report. |

---

## 8. What Is Still Open

1. **Frontend Integration (Phase 6):** Connect the Next.js UI (`frontend/`) to the FastAPI `/api/v1` backend endpoints, replacing mock data (`frontend/src/mock/`) with real API calls for tender lists, detail views, buyer stats, and investigation case management.
2. **Authentication / JWT Auth:** The user and role tables exist in PostgreSQL; adding OAuth2/JWT token verification to sensitive endpoints (e.g., case mutations) will complete enterprise security.
