# End-to-End Data & Execution Flows

This guide traces two complete, real-world lifecycle journeys through the codebase:
1. **The Data Journey:** How a single raw procurement record moves from an unparsed raw CSV, through cleaning, feature engineering, machine learning isolation, rule weighting, explainable AI attribution, PostgreSQL ingestion, and onto the screen in a Next.js interface.
2. **The Auditor Action Journey:** What happens under the hood when a human auditor logs in, opens that tender, initiates a formal case, appends a case note, and escalates the investigation.

Every step cites real file paths, function names, database tables, and verbatim empirical values.

---

## 1. Flow 1: Tracing One Tender from Raw Data to the Screen

We trace real tender **`65847d77-95fa-4e83-8162-47b28452b81c`** (`ocds-kjhdrl-2020_NHM_17330_1`), an emergency hospital construction procurement by the **National Health Mission, Assam** totaling **₹3,000,000,000 (₹300 Crore)** that received a **Critical Risk Score of 80.5**.

### 1.1 Text Diagram: Data Pipeline Lifecycle

```text
[Raw Tender Data]
data/raw/ted/main.csv (or data/raw/worldbank/full.jsonl)
    │
    │  src/cleaning/clean_tenders.py: clean_tender_data()
    ▼
[Cleaned Tabular Entity]
data/processed/tenders.csv (34,232 rows)
    │
    │  src/features/build_features.py: extract_all_features()
    │  ├── src/features/benford.py: compute_benford_features()
    │  └── src/features/contract_splitting.py: compute_contract_splitting_features()
    ▼
[Feature Matrix (24 dimensions)]
data/processed/features.csv
    │
    │  src/ml/isolation_forest.py: predict_anomalies()
    │  src/ml/score_all.py: compute_composite_score()
    │  src/ml/shap_explainer.py: compute_shap_drivers()
    ▼
[Scored Dataset + Drivers]
data/scored/tenders_scored.csv
    │
    │  src/db/load_postgres.py: load_tenders(), load_tender_scores(), load_score_drivers()
    ▼
[PostgreSQL 16 Database]
Tables: tenders, tender_scores, score_drivers
    │
    │  HTTP GET /api/v1/tenders/65847d77-95fa-4e83-8162-47b28452b81c
    │  backend/routers/v1/tenders.py: read_tender()
    │  backend/services/tender_service.py: get_tender_by_id()
    ▼
[FastAPI REST API Response]
JSON Payload with score (80.5), risk_band ("Critical"), and SHAP drivers
    │
    │  frontend/src/api/hooks.ts: useTenderDetail()
    │  frontend/src/api/client.ts: apiClient.getTender()
    ▼
[Next.js 16 Frontend Screen]
frontend/src/app/procurement/contracts/[id]/page.tsx
Components: ScoreBadge.tsx, DossierView.tsx, ScoreDriversTable.tsx
```

---

### 1.2 Step-by-Step Technical Execution

#### Step 1: Raw Data Ingestion
- **File:** `data/raw/ted/main.csv` (originating from `data/raw/worldbank/full.jsonl` line 17,330).
- **Function:** `src/cleaning/clean_tenders.py:parse_raw_tenders()`
- **What happens:** The raw data contains unstructured strings, Indian date formats (`DD-MM-YYYY HH:MM`), unstandardized procurement categories, and string currency numbers with commas. The raw record contains:
  ```json
  {
    "tender.id": "2020_NHM_17330_1",
    "ocid": "ocds-kjhdrl-2020_NHM_17330_1",
    "tender.title": "Speedy Construction of 300 Bedded COVID19 Hospitals at Lakhimpur Dibrugarh Bongaigaon Silchar and Guwahati using Pre-Fabricated Modular Construction Technology on Turnkey Basis under NHM Assam",
    "tender.value.amount": "3000000000",
    "buyer.name": "National Health Mission",
    "tender.datePublished": "28-03-2020 14:00",
    "tender.tenderPeriod.durationInDays": "3",
    "tender.numberOfTenderers": "1"
  }
  ```

#### Step 2: Data Cleaning & Normalization
- **File:** `src/cleaning/clean_dates.py` & `src/cleaning/clean_tenders.py`
- **Functions:** `clean_date_columns()`, `normalize_procurement_categories()`
- **What happens:**
  1. Generates a deterministic UUID primary key `65847d77-95fa-4e83-8162-47b28452b81c`.
  2. Converts dates to ISO-8601 with timezone: `2020-03-28T14:00:00+05:30`.
  3. Maps category to strict enum `'Works'`.
  4. Resolves the buyer name to buyer entity `0ca6b348-bf56-42fe-b4b8-8491d7d0ceb7` (`National Health Mission`).
  5. Writes cleaned row to [`data/processed/tenders.csv`](file:///c:/MY_DATA/EDI_SEMV/data/processed/tenders.csv).

#### Step 3: Forensic Feature Engineering
- **File:** [`src/features/build_features.py`](file:///c:/MY_DATA/EDI_SEMV/src/features/build_features.py)
- **Function:** `extract_all_features(tenders_df, buyers_df)`
- **What happens:** Extracts 24 numeric dimensions for this tender:
  - **Temporal Integrity:** Publication occurred on Saturday (`is_weekend_publication = 1`). Submission duration is 3.1 days (`is_rushed_submission = 1`, `duration_days = 3`).
  - **Competition Risk:** Single bidder on a Works notice (`is_single_bidder = 1`, `high_value_single_bidder = 1`).
  - **Contract Splitting (Smurfing):** [`src/features/contract_splitting.py:compute_contract_splitting_features()`](file:///c:/MY_DATA/EDI_SEMV/src/features/contract_splitting.py) checks rolling 14-day and 30-day windows. Because ₹300 Cr is far above statutory clearance levels and shares department codes with other concurrent orders, `splitting_risk_score = 0.85`.
  - **Benford's Law:** [`src/features/benford.py:compute_benford_features()`](file:///c:/MY_DATA/EDI_SEMV/src/features/benford.py) inspects the leading digit (`3`). The cost ₹3,000,000,000 has 9 trailing zeroes (`is_suspicious_round_number = 1`).
  - **Buyer Value Z-Score:** Value ₹300 Cr is 3.6 standard deviations above normal for National Health Mission (`buyer_value_zscore = 3.61`).
  - Writes to [`data/processed/features.csv`](file:///c:/MY_DATA/EDI_SEMV/data/processed/features.csv).

#### Step 4: Machine Learning Model Scoring
- **Files:** [`src/ml/isolation_forest.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/isolation_forest.py) & [`src/ml/score_all.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/score_all.py)
- **Functions:** `predict_anomalies()`, `compute_composite_score()`
- **What happens:**
  1. The trained `IsolationForest` (200 trees, 5% contamination) isolates this row very close to tree roots due to extreme values in `buyer_value_zscore` and `is_rushed_submission`. Anomaly score is computed as `100.0`.
  2. The composite scorer weights the four pillars defined in [`config/pipeline.yaml`](file:///c:/MY_DATA/EDI_SEMV/config/pipeline.yaml):
     $$\text{Composite Score} = (0.35 \times 100.0) + (0.25 \times 62.0) + (0.20 \times 50.0) + (0.20 \times 100.0) = 80.5$$
  3. Risk band mapping: Score $\ge 75.0 \implies \text{risk\_band} = \text{"Critical"}$.

#### Step 5: Explainable AI Attribution (SHAP)
- **File:** [`src/ml/shap_explainer.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/shap_explainer.py)
- **Functions:** `compute_shap_drivers()`, `generate_audit_explanation()`
- **What happens:**
  1. SHAP `TreeExplainer` computes local feature attributions (Shapley values). The top 3 drivers are:
     - Rank 1: `is_rushed_submission` (magnitude: `+1.4487`, direction: `increases_anomaly_risk`)
     - Rank 2: `is_single_bidder` (magnitude: `+1.1668`, direction: `increases_anomaly_risk`)
     - Rank 3: `high_value_single_bidder` (magnitude: `+1.0707`, direction: `increases_anomaly_risk`)
  2. Generates the synthesized explanation text:
     > *"Primary model risk indicators: Rushed Submission Window (< 7 Days), Single Bidder Participation Indicator; Single-bidder participation pattern on a high-value contract (₹3,000,000,000); Shortened submission window of 3.1 days; Published on a weekend / non-working day; Contract value is 3.6 standard deviations above normal for this procuring entity."*
  3. Writes to [`data/scored/tenders_scored.csv`](file:///c:/MY_DATA/EDI_SEMV/data/scored/tenders_scored.csv).

#### Step 6: Database Ingestion
- **File:** [`src/db/load_postgres.py`](file:///c:/MY_DATA/EDI_SEMV/src/db/load_postgres.py)
- **Functions:** `load_tenders()`, `load_tender_scores()`, `load_score_drivers()`
- **What happens:**
  - Performs idempotent upserts via PostgreSQL `ON CONFLICT (tender_id) DO UPDATE`.
  - Row saved into `tenders` table.
  - Row saved into `tender_scores` table (`score_id: 340a34ca-62b8-47ef-865e-22cb63f68731`, `risk_score: 80.5`, `risk_band: 'Critical'`).
  - 3 rows saved into `score_drivers` table linked to `tender_id`.

#### Step 7: API Serving
- **File:** [`backend/routers/v1/tenders.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/tenders.py)
- **Function:** `read_tender(tender_id: UUID)`
- **What happens:**
  1. FastAPI receives `GET /api/v1/tenders/65847d77-95fa-4e83-8162-47b28452b81c`.
  2. Middleware validates bearer token, checks rate limiting, and extracts user role.
  3. `backend/services/tender_service.py:get_tender_by_id()` joins `tenders`, `buyers`, `tender_scores`, and `score_drivers`.
  4. Returns validated Pydantic model [`backend/schemas/tender.py:TenderDetailResponse`](file:///c:/MY_DATA/EDI_SEMV/backend/schemas/tender.py).

#### Step 8: Frontend Presentation
- **File:** [`frontend/src/app/procurement/contracts/[id]/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/procurement/contracts/[id]/page.tsx)
- **What happens:**
  1. The page component uses hook `useTenderDetail(id)` ([`frontend/src/api/hooks.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/api/hooks.ts)).
  2. TanStack React Query makes the HTTP request and caches the result.
  3. Renders a crimson **Critical** badge (`ScoreBadge.tsx`), the breakdown of 7 red flags, the SHAP driver impact cards, and the button to **"Open Forensic Investigation"**.

---

## 2. Flow 2: Tracing One Auditor Action (Login to Case Escalation)

Now we follow Field Forensic Auditor **`auditor@assam.gov.in`** taking an action on the Critical tender above: logging in, reviewing the dossier, creating an investigation case, adding a field note, and escalating to senior supervisors.

### 2.1 Text Diagram: Auditor Case Management Lifecycle

```text
[Auditor at Browser]
Login Form: email: "auditor@assam.gov.in", password: "Auditor@2026"
    │
    │  POST /api/v1/auth/login
    │  backend/routers/v1/auth.py: login()
    │  backend/core/auth.py: verify_password() (Argon2id)
    ▼
[JWT Access Token Issued]
Token stored in localStorage('gov_auditor_token')
    │
    │  Auditor views /procurement/contracts/65847d77-95fa-4e83-8162-47b28452b81c
    │  Clicks "Open Investigation Case"
    ▼
[Create Case Form Submission]
frontend/src/app/investigations/create-case/page.tsx
    │
    │  POST /api/v1/investigations
    │  Payload: { tender_id, title: "Urgent COVID Hospital Audit", priority: "HIGH", summary: "..." }
    │  backend/routers/v1/investigations.py: create_case()
    │  backend/services/investigation_service.py: create_investigation()
    ▼
[Database Transaction (Atomicity)]
1. INSERT INTO investigations (...) RETURNING investigation_id
2. INSERT INTO audit_log (action='INVESTIGATION_CREATED', entity_id=..., changes={...})
    │
    │  Auditor attaches field observation note
    │  POST /api/v1/investigations/{id}/notes
    │  backend/services/investigation_service.py: add_note()
    ▼
[Database Transaction]
1. INSERT INTO investigation_notes (...)
2. INSERT INTO audit_log (action='INVESTIGATION_NOTE_ADDED')
    │
    │  Supervisor approves escalation to Anti-Corruption Bureau
    │  PATCH /api/v1/investigations/{id} with status='ESCALATED'
    │  backend/core/rbac.py: require_permission(Permission.ESCALATE_CASE)
    │  backend/services/investigation_service.py: update_investigation()
    ▼
[Database Transaction]
1. UPDATE investigations SET status='ESCALATED', updated_at=NOW()
2. INSERT INTO audit_log (action='INVESTIGATION_STATUS_CHANGED', changes={"status": {"old": "OPEN", "new": "ESCALATED"}})
```

---

### 2.2 Step-by-Step Technical Execution

#### Step 1: Auditor Authentication & Token Issuance
- **Frontend Action:** The auditor inputs credentials at `/login` ([`frontend/src/app/login/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/login/page.tsx)).
- **API Call:** `POST /api/v1/auth/login` with body `{"email": "auditor@assam.gov.in", "password": "Auditor@2026"}`.
- **Backend Code:**
  - Route: [`backend/routers/v1/auth.py:login()`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/auth.py)
  - Service: [`backend/core/auth.py:verify_password()`](file:///c:/MY_DATA/EDI_SEMV/backend/core/auth.py) verifies the Argon2id hash against the database `password_hash`.
  - Token Generation: [`backend/core/auth.py:create_access_token()`](file:///c:/MY_DATA/EDI_SEMV/backend/core/auth.py) signs a JWT containing:
    ```json
    {
      "sub": "auditor@assam.gov.in",
      "user_id": "0df81e8c-8cf2-4a0b-bc17-48f8c0dae001",
      "role": "auditor",
      "exp": 1792680000
    }
    ```
- **Frontend Storage:** Stored in browser `localStorage.setItem('gov_auditor_token', token)` and loaded into React state via `AuthContext` ([`frontend/src/context/AuthContext.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/context/AuthContext.tsx)).

#### Step 2: Opening an Investigation Case
- **Frontend Action:** Auditor navigates to the Critical tender page and clicks **"Open Investigation Case"**, redirecting to `/investigations/create-case?tender_id=65847d77-95fa-4e83-8162-47b28452b81c`.
- **API Call:** `POST /api/v1/investigations` with header `Authorization: Bearer <token>`.
- **Backend Code:**
  - Router: [`backend/routers/v1/investigations.py:create_case()`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py)
  - RBAC Check: Enforces `Permission.MANAGE_CASES` (held by `auditor`, `senior_auditor`, `administrator`).
  - Service: [`backend/services/investigation_service.py:create_investigation()`](file:///c:/MY_DATA/EDI_SEMV/backend/services/investigation_service.py)
- **Database Writes:**
  1. Creates row in `investigations` table:
     - `investigation_id`: `e493b821-6571-4601-8e0f-90de2bfcb401`
     - `tender_id`: `65847d77-95fa-4e83-8162-47b28452b81c`
     - `status`: `'OPEN'`
     - `priority`: `'HIGH'`
     - `opened_by`: `0df81e8c-8cf2-4a0b-bc17-48f8c0dae001`
  2. Creates immutable audit log entry in `audit_log`:
     - `action`: `'INVESTIGATION_CREATED'`
     - `entity_type`: `'investigation'`
     - `entity_id`: `'e493b821-6571-4601-8e0f-90de2bfcb401'`
     - `user_id`: `0df81e8c-8cf2-4a0b-bc17-48f8c0dae001`
     - `changes`: `{"tender_id": "...", "title": "...", "priority": "HIGH", "status": "OPEN"}`

#### Step 3: Attaching a Forensic Observation Note
- **Frontend Action:** On the case page (`/investigations/[id]`), the auditor enters text:
  > *"Verified tender notice against Assam Gazette. The 3.1-day submission window was justified by NHM under Disaster Management Act Section 50, but contractor advance payment vouchers require Treasury reconciliation."*
- **API Call:** `POST /api/v1/investigations/e493b821-6571-4601-8e0f-90de2bfcb401/notes`
- **Backend Code:**
  - Route: [`backend/routers/v1/investigations.py:add_case_note()`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py)
  - Service: [`backend/services/investigation_service.py:add_note()`](file:///c:/MY_DATA/EDI_SEMV/backend/services/investigation_service.py)
- **Database Writes:**
  1. Inserts into `investigation_notes`:
     - `note_id`: UUID
     - `investigation_id`: `e493b821-6571-4601-8e0f-90de2bfcb401`
     - `note_text`: String
     - `author_id`: `0df81e8c-8cf2-4a0b-bc17-48f8c0dae001`
  2. Inserts into `audit_log`:
     - `action`: `'INVESTIGATION_NOTE_ADDED'`
     - `changes`: `{"note_id": "...", "snippet": "Verified tender notice against Assam Gazette..."}`

#### Step 4: Supervisory Escalation
- **Frontend Action:** A Senior Auditor reviews the note and clicks **"Escalate Case"**.
- **API Call:** `PATCH /api/v1/investigations/e493b821-6571-4601-8e0f-90de2bfcb401` with body `{"status": "ESCALATED"}`.
- **Backend Code:**
  - Route: [`backend/routers/v1/investigations.py:update_case()`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/investigations.py)
  - RBAC Check: Checks if user possesses `Permission.ESCALATE_CASE`.
    - If attempted by a junior `auditor` or `public`, the endpoint raises `HTTP 403 Forbidden`: *"User role 'auditor' lacks required permission 'cases:escalate'"*.
    - Authorized for `senior_auditor` and `administrator`.
  - Service: [`backend/services/investigation_service.py:update_investigation()`](file:///c:/MY_DATA/EDI_SEMV/backend/services/investigation_service.py)
- **Database Writes:**
  1. Updates `investigations` row: `status = 'ESCALATED'`, `updated_at = NOW()`.
  2. Inserts into `audit_log`:
     - `action`: `'INVESTIGATION_STATUS_CHANGED'`
     - `changes`: `{"status": {"old": "OPEN", "new": "ESCALATED"}}`

#### Step 5: Immutable Audit Log Guard Trigger
- **File:** [`alembic/versions/0001_initial_schema.py`](file:///c:/MY_DATA/EDI_SEMV/alembic/versions/0001_initial_schema.py) (lines 310–330).
- **Trigger:** `trg_audit_log_append_only` on table `audit_log`.
- **What happens:** If a malicious database administrator or compromised process executes `UPDATE audit_log` or `DELETE FROM audit_log`, the PostgreSQL engine aborts the transaction immediately:
  ```sql
  RAISE EXCEPTION 'audit_log is append-only. UPDATE and DELETE statements are prohibited.';
  ```
  This guarantees that all forensic case trails satisfy statutory evidentiary audit compliance.

---

Proceed to [`03_DATASETS.md`](file:///c:/MY_DATA/EDI_SEMV/docs/guide/03_DATASETS.md) to inspect every dataset, schema definition, and known data problem in the repository.
