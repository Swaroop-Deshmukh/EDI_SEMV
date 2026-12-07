# 09. Developer Cookbook: How to Change Things

This document is the primary operational manual for maintaining and extending the AI Public Procurement Auditor. Every recipe includes the **exact files to touch**, the **order of operations**, the **verification commands**, and **what commonly breaks**.

---

## Table of Recipes

1. [Add a New Feature to the ML Model & Re-Score](#recipe-1-add-a-new-feature-to-the-ml-model--re-score)
2. [Change Risk Weights, Thresholds or Risk Bands](#recipe-2-change-risk-weights-thresholds-or-risk-bands)
3. [Add a New Database Column or Table End-to-End](#recipe-3-add-a-new-database-column-or-table-end-to-end)
4. [Add a New API Endpoint End-to-End](#recipe-4-add-a-new-api-endpoint-end-to-end)
5. [Add a New Frontend Page & Connect to API](#recipe-5-add-a-new-frontend-page--connect-to-api)
6. [Add a New Role or Permission](#recipe-6-add-a-new-role-or-permission)
7. [Load a New Dataset (e.g., State Awards or Bid Logs)](#recipe-7-load-a-new-dataset)
8. [Change UI Text or Add a New Language](#recipe-8-change-ui-text-or-add-a-new-language)
9. [Update Dependencies Safely](#recipe-9-update-dependencies-safely)
10. [Run, Debug and Add Tests](#recipe-10-run-debug-and-add-tests)

---

## Recipe 1: Add a New Feature to the ML Model & Re-Score

Use this recipe when engineering a new predictive feature (e.g. `is_amendment_heavy` or `ratio_award_to_estimate`).

### Files to Touch (In Order)

1. **[`config/pipeline.yaml`](file:///c:/MY_DATA/EDI_SEMV/config/pipeline.yaml)**
   Add any statutory threshold or parameter needed by your feature under `features:`.
2. **[`src/features/build_features.py`](file:///c:/MY_DATA/EDI_SEMV/src/features/build_features.py)**
   In `extract_all_features()`, compute your new column on `df` and handle missing / NaN values.
3. **[`src/ml/train_models.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/train_models.py)**
   Add the new column name to the `MODEL_FEATURES` list. Update `_prepare_feature_matrix()` if special imputation is required.
4. **[`src/ml/explainability.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/explainability.py)**
   Add your feature to `FEATURE_HUMAN_NAMES` dictionary so SHAP visualizations display a plain-language label instead of a raw snake_case column name.
5. **[`backend/db/models.py`](file:///c:/MY_DATA/EDI_SEMV/backend/db/models.py)**
   If you want the feature persisted in the database, add a `Column(Float, nullable=True)` to `TenderFeatureModel`.

### Step-by-Step Instructions

1. Define the logic in `src/features/build_features.py`:
   ```python
   # Example: Ratio of contract duration to estimate value
   df["duration_to_value_ratio"] = (df["duration_days_clean"] + 1.0) / (df["log_estimated_value"] + 1.0)
   ```
2. Append to `MODEL_FEATURES` in `src/ml/train_models.py`:
   ```python
   MODEL_FEATURES = [
       # ... existing 18 features ...
       "duration_to_value_ratio",
   ]
   ```
3. Map in `FEATURE_HUMAN_NAMES` in `src/ml/explainability.py`:
   ```python
   FEATURE_HUMAN_NAMES["duration_to_value_ratio"] = "Contract Duration-to-Value Density"
   ```
4. Re-train model and generate updated scores:
   ```bash
   python -c "from backend.services.pipeline_job import execute_pipeline_job; execute_pipeline_job(trigger_type='manual')"
   ```

### Verification Command

```bash
python -c "
import joblib, pandas as pd
bundle = joblib.load('models/isolation_forest.joblib')
print('Active Model Features:', bundle['feature_names'])
assert 'duration_to_value_ratio' in bundle['feature_names']
df = pd.read_csv('data/scored/tenders_scored.csv', nrows=5)
print('Scored sample contains feature:', 'duration_to_value_ratio' in df.columns)
"
```

### What Commonly Breaks

- **NaNs in Feature Matrix**: Isolation Forest will fail during `fit()` if any values in your new feature are `NaN` or `Inf`. Always use `.fillna()` or `np.clip()`.
- **Feature Name Mismatch**: If `MODEL_FEATURES` has a column not produced by `build_features.py`, training will crash with a `KeyError`.

---

## Recipe 2: Change Risk Weights, Thresholds or Risk Bands

Use this recipe to tune risk sensitivity (e.g. increase weight of single bidders or change the Critical cutoff).

### Files to Touch (In Order)

1. **[`config/pipeline.yaml`](file:///c:/MY_DATA/EDI_SEMV/config/pipeline.yaml)**
   Modify the weights, rule point assignments, or risk band cutoffs.
2. **[`src/ml/risk_scorer.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/risk_scorer.py)**
   (Only if you added a brand-new sub-pillar). If just changing numbers, `risk_scorer.py` reads `pipeline.yaml` dynamically!
3. **[`frontend/src/app/procurement/contracts/[id]/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/procurement/contracts/[id]/page.tsx)**
   Update the badge color threshold constants if frontend hardcodes band ranges for display.

### Step-by-Step Instructions

1. Open `config/pipeline.yaml` and edit the `scoring` block:
   ```yaml
   scoring:
     weights:
       model: 0.30        # Reduced from 0.35
       procurement: 0.30  # Increased competition weight from 0.25
       timing: 0.20
       forensic: 0.20
       # RULE: All 4 weights MUST sum to exactly 1.0!

     risk_bands:
       critical_cutoff: 80.0  # Raised from 75.0 to reduce false alerts
       high_cutoff: 60.0      # Raised from 55.0
       medium_cutoff: 35.0    # Raised from 30.0
   ```
2. Recompute composite risk scores across all tenders:
   ```bash
   python -c "
   import pandas as pd
   from src.ml.risk_scorer import calculate_composite_risk_scores
   import joblib

   df_feat = pd.read_csv('data/processed/features_extracted.csv')
   bundle = joblib.load('models/isolation_forest.joblib')
   from src.ml.train_models import _prepare_feature_matrix
   X = _prepare_feature_matrix(df_feat, bundle['feature_names'])
   X_scaled = bundle['scaler'].transform(X)
   raw_scores = bundle['model'].score_samples(X_scaled)
   # Normalize to 0-1
   min_s, max_s = raw_scores.min(), raw_scores.max()
   norm_scores = 1.0 - (raw_scores - min_s) / (max_s - min_s + 1e-9)
   scored = calculate_composite_risk_scores(df_feat, norm_scores)
   scored.to_csv('data/scored/tenders_scored.csv', index=False)
   print('Rescoring complete. New risk bands:')
   print(scored['risk_band'].value_counts())
   "
   ```

### Verification Command

```bash
python -c "
import pandas as pd
df = pd.read_csv('data/scored/tenders_scored.csv')
print(df['risk_band'].value_counts())
assert df[df['risk_score'] >= 80.0]['risk_band'].iloc[0] == 'Critical'
"
```

### What Commonly Breaks

- **Weights do not sum to 1.0**: If weights sum to `1.15`, tender scores can exceed `100.0`. `risk_scorer.py` clips to `100.0`, but proportionality is skewed.
- **Cache in Backend Memory**: If the FastAPI backend is running, restart it so that `backend.services.scoring_service` reloads the updated configuration.

---

## Recipe 3: Add a New Database Column or Table End-to-End

Use this recipe to store additional information in PostgreSQL (e.g. adding `contractor_pan` to `tenders` or a new `vendor_blacklist` table).

### Files to Touch (In Order)

1. **[`backend/db/models.py`](file:///c:/MY_DATA/EDI_SEMV/backend/db/models.py)**: Declare the SQLAlchemy model or column.
2. **Alembic Migration**: Generate and apply migration via terminal.
3. **[`backend/schemas/`](file:///c:/MY_DATA/EDI_SEMV/backend/schemas)**: Add field to Pydantic schemas (`tender.py`).
4. **[`backend/core/masking.py`](file:///c:/MY_DATA/EDI_SEMV/backend/core/masking.py)**: If sensitive, add masking rule.
5. **[`frontend/src/api/types.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/api/types.ts)**: Add field to TypeScript interface.
6. **[`frontend/src/app/...`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app)**: Render in UI component.

### Step-by-Step Instructions

1. Edit `backend/db/models.py`:
   ```python
   # In TenderModel:
   contractor_pan = Column(String(20), nullable=True, index=True)
   ```
2. Generate migration:
   ```bash
   alembic revision --autogenerate -m "add_contractor_pan_to_tenders"
   ```
3. Inspect generated migration in `alembic/versions/` to verify correctness.
4. Apply migration:
   ```bash
   alembic upgrade head
   ```
5. Update `backend/schemas/tender.py`:
   ```python
   class TenderDetail(TenderSummary):
       # ...
       contractor_pan: Optional[str] = None
   ```
6. Update `frontend/src/api/types.ts`:
   ```typescript
   export interface TenderDetail extends TenderListItem {
     contractor_pan?: string | null;
   }
   ```

### Verification Command

```bash
python -c "
from backend.db.session import engine
from sqlalchemy import text
with engine.connect() as conn:
    res = conn.execute(text(\"SELECT column_name FROM information_schema.columns WHERE table_name='tenders' AND column_name='contractor_pan';\"))
    col = res.fetchone()
    print('Discovered column in PostgreSQL:', col)
    assert col is not None
"
```

### What Commonly Breaks

- **Forgot `alembic upgrade head`**: Code works locally if using SQLite or existing tests, but crashes in Docker with `psycopg2.errors.UndefinedColumn`.
- **Target Metadata Missing**: If creating a brand-new table, remember to import the new class into [`backend/db/__init__.py`](file:///c:/MY_DATA/EDI_SEMV/backend/db/__init__.py) so Alembic detects it.

---

## Recipe 4: Add a New API Endpoint End-to-End

Use this recipe to add a new REST capability (e.g. `GET /api/v1/tenders/{id}/timeline`).

### Files to Touch (In Order)

1. **[`backend/schemas/`](file:///c:/MY_DATA/EDI_SEMV/backend/schemas)**: Create request/response Pydantic models.
2. **[`backend/services/`](file:///c:/MY_DATA/EDI_SEMV/backend/services)**: Implement database query & business logic.
3. **[`backend/routers/v1/`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1)**: Declare endpoint path, HTTP method, and role dependency.
4. **[`backend/routers/v1/__init__.py`](file:///c:/MY_DATA/EDI_SEMV/backend/routers/v1/__init__.py)**: (Only if creating a new router file). Mount in `api_v1_router`.
5. **[`frontend/src/api/client.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/api/client.ts)**: Add wrapper method to `apiClient`.

### Step-by-Step Instructions

1. Create schema in `backend/schemas/tender.py`:
   ```python
   class TenderTimelineItem(BaseModel):
       event_name: str
       event_date: Optional[datetime]
       status: str
   ```
2. Add service logic in `backend/services/tender_service.py`:
   ```python
   def get_tender_timeline(tender_id: str, db: Session) -> list[dict]:
       # query milestones and publications
       return [...]
   ```
3. Add router route in `backend/routers/v1/tenders.py`:
   ```python
   @router.get("/{tender_id}/timeline", response_model=list[TenderTimelineItem])
   def get_timeline(
       tender_id: str,
       current_user: CurrentUser = Depends(require_role(RoleEnum.AUDITOR, RoleEnum.SENIOR_AUDITOR)),
       db: Session = Depends(get_db),
   ):
       return get_tender_timeline(tender_id, db)
   ```
4. Add client call in `frontend/src/api/client.ts`:
   ```typescript
   async getTenderTimeline(tenderId: string): Promise<TenderTimelineItem[]> {
     return request<TenderTimelineItem[]>(`/api/v1/tenders/${tenderId}/timeline`);
   }
   ```

### Verification Command

```bash
python -c "
from fastapi.testclient import TestClient
from backend.main import app
from backend.core.auth import create_access_token

client = TestClient(app)
token = create_access_token(data={'sub': 'auditor@procurement.gov.in', 'role': 'auditor'})
res = client.get('/api/v1/tenders/test-tender-id/timeline', headers={'Authorization': f'Bearer {token}'})
print('HTTP Status:', res.status_code)
assert res.status_code in (200, 404)
"
```

### What Commonly Breaks

- **Route Shadowing**: If you declare `@router.get("/{tender_id}")` *before* `@router.get("/export")`, FastAPI will treat `"export"` as a `tender_id` path parameter! Always place static subpaths before parameterized ones.
- **Unregistered Exception**: If service raises an unhandled error, it returns a 500 without `AppException` formatting. Wrap business errors with `NotFoundError` or `ConflictError`.

---

## Recipe 5: Add a New Frontend Page & Connect to API

Use this recipe to create a new UI dashboard view (e.g. `frontend/src/app/procurement/anomalies/page.tsx`).

### Files to Touch (In Order)

1. **[`frontend/src/app/procurement/anomalies/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app)**: Create page component.
2. **[`frontend/src/components/layout/Sidebar.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/components/layout/Sidebar.tsx)**: Add navigation link to sidebar menu.
3. **[`frontend/src/i18n/translations.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/i18n/translations.ts)**: Add multilingual page title and labels.

### Step-by-Step Instructions

1. Create `frontend/src/app/procurement/anomalies/page.tsx`:
   ```tsx
   'use client';

   import React, { useEffect, useState } from 'react';
   import { apiClient } from '@/api/client';
   import { useTranslation } from '@/i18n/LanguageContext';
   import { RiskBadge } from '@/components/common/RiskBadge';

   export default function AnomaliesPage() {
     const { t } = useTranslation();
     const [items, setItems] = useState([]);
     const [loading, setLoading] = useState(true);

     useEffect(() => {
       apiClient.getTenders({ risk_band: 'Critical', page: 1, page_size: 20 })
         .then(res => setItems(res.items))
         .finally(() => setLoading(false));
     }, []);

     if (loading) return <div className="p-8 text-slate-500">Loading anomalies...</div>;

     return (
       <div className="p-6 space-y-6">
         <h1 className="text-2xl font-bold text-slate-900">Critical Anomalies</h1>
         {/* Render items table */}
       </div>
     );
   }
   ```
2. Register link in `frontend/src/components/layout/Sidebar.tsx`:
   ```tsx
   { name: 'Anomalies', href: '/procurement/anomalies', icon: AlertTriangle }
   ```

### Verification Command

```bash
cd frontend && npm run build
```

### What Commonly Breaks

- **Missing `'use client'` Directive**: If using React hooks (`useState`, `useEffect`) without `'use client'` on line 1, Next.js build fails with a server-component error.
- **Next.js Link vs Anchor**: Always use `<Link href="...">` from `next/link` instead of raw `<a href="...">` to prevent full browser page refreshes.

---

## Recipe 6: Add a New Role or Permission

Use this recipe to add a granular role (e.g. `external_auditor` or `cag_inspector`).

### Files to Touch (In Order)

1. **[`backend/core/rbac.py`](file:///c:/MY_DATA/EDI_SEMV/backend/core/rbac.py)**:
   Add entry to `RoleEnum` and define its allowed permissions in `ROLE_PERMISSIONS`.
2. **[`backend/core/masking.py`](file:///c:/MY_DATA/EDI_SEMV/backend/core/masking.py)**:
   Define masking rules in `apply_role_masking()` for the new role.
3. **[`frontend/src/types/index.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/types/index.ts)**:
   Add role string to `UserRole` union type and create mock user in `SYSTEM_USERS`.

### Step-by-Step Instructions

1. In `backend/core/rbac.py`:
   ```python
   class RoleEnum(str, Enum):
       # ...
       CAG_INSPECTOR = "cag_inspector"


   ROLE_PERMISSIONS[RoleEnum.CAG_INSPECTOR.value] = {
       Permission.TENDERS_READ,
       Permission.BUYERS_READ,
       Permission.STATS_READ,
       Permission.AUDIT_LOG_READ,
   }
   ```
2. In `backend/core/masking.py`:
   ```python
   if normalized_role in ("administrator", "senior_auditor", "cag_inspector"):
       return payload  # Full unmasked access
   ```
3. In `frontend/src/types/index.ts`:
   ```typescript
   export type UserRole = 'administrator' | 'senior_auditor' | 'auditor' | 'public' | 'cag_inspector';
   ```

### Verification Command

```bash
pytest tests/test_security_rbac.py -v
```

### What Commonly Breaks

- **Forgotten `normalize_role()` entry**: If user specifies `"CAG Inspector"` with spaces or different case, normalization might fall back to `public`. Always add variations to `normalize_role()`.

---

## Recipe 7: Load a New Dataset

Use this recipe when integrating new state procurement dumps or revised World Bank contracts.

### Files to Touch (In Order)

1. **`data/raw/`**: Place raw CSV files into this directory.
2. **[`src/data/validate_raw.py`](file:///c:/MY_DATA/EDI_SEMV/src/data/validate_raw.py)**: Add Pandera schema validation.
3. **[`src/db/load_postgres.py`](file:///c:/MY_DATA/EDI_SEMV/src/db/load_postgres.py)**: Add bulk ingestion method using `ON CONFLICT DO NOTHING`.
4. **Rescoring**: Trigger pipeline run to ingest and calculate features.

### Step-by-Step Instructions

1. Copy CSV to `data/raw/new_procurement_records.csv`.
2. Add loader routine in `src/db/load_postgres.py`:
   ```python
   def load_new_records(csv_path: str, engine):
       df = pd.read_csv(csv_path)
       # Clean columns to match table schema
       # Use insert with on_conflict_do_nothing()
   ```
3. Execute load:
   ```bash
   python -m src.db.load_postgres
   ```

### Verification Command

```bash
python scripts/verify_counts.py
```

### What Commonly Breaks

- **Encoding Errors**: Indian government CSV exports often contain `ISO-8859-1` or `cp1252` currency characters (₹) instead of pure `UTF-8`. Always pass `encoding="utf-8-sig"` or fallback to `latin1`.
- **Duplicate Primary Keys**: Always use UPSERT or `ON CONFLICT DO NOTHING` to prevent aborted transactions.

---

## Recipe 8: Change UI Text or Add a New Language

Use this recipe to fix UI wording or introduce a fourth language (e.g. Bengali).

### Files to Touch (In Order)

1. **[`frontend/src/i18n/translations.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/i18n/translations.ts)**:
   Add the language code to `Locale` type and define dictionary keys.
2. **[`frontend/src/components/layout/Header.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/components/layout/Header.tsx)**:
   Add language selector dropdown option.

### Step-by-Step Instructions

1. In `frontend/src/i18n/translations.ts`:
   ```typescript
   export type Locale = 'en' | 'hi' | 'as' | 'bn'; // Added 'bn' (Bengali)

   export const translations: Record<Locale, Translations> = {
     en: { ... },
     hi: { ... },
     as: { ... },
     bn: {
       common: { appTitle: 'পাবলিক প্রকিউরমেন্ট অডিটর', ... },
       // ...
     }
   };
   ```
2. In `frontend/src/i18n/LanguageContext.tsx`:
   Update validation to accept `'bn'`.

### Verification Command

```bash
cd frontend && npm run build
```

---

## Recipe 9: Update Dependencies Safely

### Python Dependencies

1. Update version in [`requirements.txt`](file:///c:/MY_DATA/EDI_SEMV/requirements.txt).
2. Install in local virtual environment:
   ```bash
   pip install -r requirements.txt
   ```
3. Run test suite to verify no deprecation breakage:
   ```bash
   pytest -v
   ```

### Frontend Dependencies

1. Run `npm install <package>@latest` inside `frontend/`.
2. Run TypeScript build check:
   ```bash
   cd frontend && npm run build
   ```
3. Run Playwright E2E tests:
   ```bash
   npx playwright test
   ```

---

## Recipe 10: Run, Debug and Add Tests

### Running the Test Suite

```bash
# Run all tests
pytest

# Run tests with coverage enforcement (must be >= 70%)
pytest --cov=backend --cov-report=term-missing --cov-fail-under=70

# Run a single specific test file
pytest tests/test_security_rbac.py -v -k "test_auditor_cannot_escalate"
```

### Adding a New Test

1. Create or open test file under [`tests/`](file:///c:/MY_DATA/EDI_SEMV/tests).
2. Use standard `pytest` fixtures provided in [`tests/conftest.py`](file:///c:/MY_DATA/EDI_SEMV/tests/conftest.py):
   - `client`: FastAPI `TestClient`
   - `db_session`: Clean scoped SQLAlchemy session
   - `auditor_token_headers`: Pre-authenticated headers for `auditor`
   - `admin_token_headers`: Pre-authenticated headers for `administrator`

Example test:
```python
def test_auditor_can_create_label(client, auditor_token_headers):
    payload = {
        "tender_id": "test-tender-123",
        "disposition": "Confirmed Issue",
        "reason": "Single bidder on ₹5 Cr contract with 2-day submission window.",
    }
    res = client.post("/api/v1/labels", json=payload, headers=auditor_token_headers)
    assert res.status_code == 201
    assert res.json()["disposition"] == "Confirmed Issue"
```
