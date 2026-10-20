# PHASE 3 REPORT: Make the Model Honest, Explainable and Measurable

**Project:** AI Public Procurement Auditor (`EDI_SEMV`)  
**Phase:** 3 — Honest, Explainable & Measurable Model  
**Branch:** `phase-3-model-explainable-measurable`  
**Date:** October 20, 2026  
**Auditor / Architect:** Senior Software Architect & Principal Data Engineer  
**Status:** COMPLETE (Ready for review)

---

## 1. Executive Summary & Goals Achieved

Phase 3 transitions the system from an opaque statistical script into an honest, fully explainable, version-controlled, and measurable audit intelligence platform:

1. **SHAP Feature Attribution across 100% of Tenders:**  
   Computed TreeExplainer SHAP values across all 34,232 tenders in [run_ml_pipeline.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/run_ml_pipeline.py). Persisted the top 3 contributing features per tender (feature name, direction, and magnitude) as both explicit columns (`shap_driver_1_feature`, `shap_driver_1_magnitude`, `shap_driver_1_direction`, etc.) and a structured JSON column (`shap_drivers`) in `data/scored/tenders_scored.csv`.
2. **Dynamic Plain-Language Auditor Rationales:**  
   Refactored [explainability.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/explainability.py) so that audit explanations are synthesized directly from each tender's top SHAP drivers and statutory forensic flags. Strictly enforced Rule 7 compliance: all language describes "risk indicators" and "unusual patterns" (never accusing named vendors or buyers of "fraud" or "corruption").
3. **Calibrated Risk Banding (Low / Medium / High / Critical):**  
   Added the canonical `risk_band` column to `tenders_scored.csv` with documented cutoffs in [config/pipeline.yaml](file:///c:/MY_DATA/EDI_SEMV/config/pipeline.yaml) (`Critical` $\ge 75.0$, `High` $\ge 55.0$, `Medium` $\ge 30.0$, `Low` $< 30.0$).
4. **Comprehensive Model Evaluation Suite (`src/ml/evaluate.py`):**  
   - **Seed Stability:** Evaluated ranking stability across random seeds (`[42, 123, 999]`), demonstrating a mean Spearman rank correlation of **0.9949** and an **85.77% Top-100 Jaccard overlap** ("High Stability").
   - **Weight Sensitivity:** Evaluated sensitivity against Model-Heavy, Rule-Heavy, and Equal-Weight alternatives, demonstrating a mean rank correlation of **0.9810** and an **87.0% Top-100 retention rate** ("Robust to Weighting").
   - **Ground-Truth Benchmarking:** Built support for `data/labels/known_cases.csv`. Created the template file and established the fallback reporting precision/recall as `"not computable yet"` pending official inquiry records.
   - **Feature Distribution Drift:** Implemented Population Stability Index (PSI) and two-sample Kolmogorov-Smirnov (KS) distance checks. Baseline self-check confirms **0 / 18 drifting features** (`STABLE`).
5. **Automated Model Artifact Versioning:**  
   Enhanced [train_models.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/train_models.py) to save versioned model artifacts incorporating the date and SHA-256 configuration hash (e.g., `isolation_forest_20261020_1453d1cd.joblib`) alongside an immutable metadata descriptor `_meta.json` recording hyperparameters, features, and score distribution metrics.
6. **Expanded Safety Net:**  
   Added 9 unit tests in [tests/test_evaluation_and_shap.py](file:///c:/MY_DATA/EDI_SEMV/tests/test_evaluation_and_shap.py). The test suite now comprises **41 passed automated tests**.

---

## 2. Honest Statistical Assessment & Model Limitations

In accordance with Phase 3 instructions, the following architectural and statistical limitations are documented honestly:

### 2.1 Fixed Anomaly Share by Construction (The Isolation Forest Contamination Constraint)
- **The Mathematical Reality:** When `contamination=0.05` is configured, Isolation Forest sets its decision threshold at the 5th percentile of the training decision scores. By construction, the model will **always flag exactly 5% of the dataset as anomalous** (~1,712 tenders out of 34,232).
- **The Implication:** If the procurement environment improves and true procedural irregularities drop to 0.5%, the model will still flag 5% of records. Conversely, if procedural compliance degrades such that 25% of tenders exhibit irregularities, the model will still only isolate the top 5%.
- **Mitigation Implemented:** Isolation Forest is treated as an *unsupervised anomaly signal* with a calibrated weight of 0.35, balanced by deterministic rule engines (procurement rules: 0.25, timing rules: 0.20, forensic splitting/Benford: 0.20).

### 2.2 Unsupervised Nature & Lack of Ground-Truth Labels
- **The Reality:** Without verified judicial or Central Vigilance Commission (CVC) case dispositions linked to tender IDs, model precision and recall cannot be empirically proven.
- **The Implication:** High anomaly scores indicate *statistical and procedural unusualness relative to historical peers*, not legal proof of fraud or corruption. All high-risk cases serve solely as triage leads for human auditors.

### 2.3 Skew from Extreme Capital Projects
- **The Reality:** Megaprojects (such as the ₹300.7 Cr emergency medical tender `2020_NHM_17330_1` or ₹800 Cr Brahmaputra bridge works) have values multiple standard deviations above the department median.
- **The Implication:** Legitimate, legally compliant infrastructure projects can receive elevated anomaly scores purely due to their magnitude. Explainable SHAP drivers isolate whether the score was driven by value alone or accompanied by procedural anomalies (such as single-day bidding windows or single-bidder monopolies).

---

## 3. Files Touched and Changes Made

| File Path | Nature of Change | Summary of Modifications |
| :--- | :--- | :--- |
| [config/pipeline.yaml](file:///c:/MY_DATA/EDI_SEMV/config/pipeline.yaml) | **Modified** | Added `shap` (top_n=3, batch_size=5000) and `evaluation` (stability seeds, top_k, drift thresholds, labels file) sections. |
| [src/config.py](file:///c:/MY_DATA/EDI_SEMV/src/config.py) | **Modified** | Added `ShapConfig` and `EvaluationConfig` dataclasses to pipeline configuration hierarchy. |
| [src/ml/explainability.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/explainability.py) | **Modified** | Implemented `compute_all_shap_values()` batch runner, `extract_top_shap_drivers()`, and dynamic SHAP-driven plain-language auditor rationales. |
| [src/ml/risk_scorer.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/risk_scorer.py) | **Modified** | Added canonical `risk_band` column (`Low`, `Medium`, `High`, `Critical`) with documented cutoffs. Preserved `risk_level` for backward compatibility. |
| [src/ml/train_models.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/train_models.py) | **Modified** | Implemented versioned model artifact naming (`isolation_forest_{date}_{hash}.joblib`) and recorded training configuration metadata to `_meta.json`. |
| [src/ml/run_ml_pipeline.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/run_ml_pipeline.py) | **Modified** | Integrated batch SHAP calculation across all 34,232 tenders, unpacked top 3 drivers into explicit columns and JSON, and updated audit reporting. |
| [src/ml/evaluate.py](file:///c:/MY_DATA/EDI_SEMV/src/ml/evaluate.py) | **Created** | Comprehensive evaluation suite: seed stability analysis, scoring weight sensitivity, ground-truth label benchmark, and feature drift detection (PSI + KS). |
| [src/pipeline.py](file:///c:/MY_DATA/EDI_SEMV/src/pipeline.py) | **Modified** | Added `--stage evaluate` option and wired evaluation stage into `stage_all`. |
| [tests/test_evaluation_and_shap.py](file:///c:/MY_DATA/EDI_SEMV/tests/test_evaluation_and_shap.py) | **Created** | 9 unit tests covering SHAP driver extraction, risk banding, seed stability, weight sensitivity, label evaluation paths, and feature drift detection. |
| [docs/ml/model_evaluation_report.md](file:///c:/MY_DATA/EDI_SEMV/docs/ml/model_evaluation_report.md) | **Created** | Consolidated evaluation report documenting limitations, stability metrics, and sensitivity analysis. |
| [docs/index.md](file:///c:/MY_DATA/EDI_SEMV/docs/index.md) | **Modified** | Updated master catalog and sitemap with model evaluation documentation. |
| [data/labels/known_cases.csv](file:///c:/MY_DATA/EDI_SEMV/data/labels/known_cases.csv) | **Created** | Template file for ground-truth benchmark cases (`tender_id,label,source,notes`). |
| [data/scored/tenders_scored.csv](file:///c:/MY_DATA/EDI_SEMV/data/scored/tenders_scored.csv) | **Regenerated** | 34,232 scored tenders with 31 primary feature/risk/SHAP driver columns. |

---

## 4. Commands Executed and Verification Results

### 4.1 Pytest Test Suite Execution (41 Tests)
```bash
pytest -v
```
**Output:**
```
============================= test session starts =============================
platform win32 -- Python 3.13.7, pytest-9.1.1, pluggy-1.6.0
rootdir: C:\MY_DATA\EDI_SEMV
plugins: anyio-4.11.0, asyncio-1.4.0, typeguard-4.6.0
collected 41 items

tests\test_benford.py .....                                              [ 12%]
tests\test_config.py .....                                               [ 24%]
tests\test_contract_splitting.py ....                                    [ 34%]
tests\test_date_window.py .....                                          [ 46%]
tests\test_evaluation_and_shap.py .........                              [ 68%]
tests\test_risk_scorer.py ......                                         [ 82%]
tests\test_validation.py .......                                         [100%]

======================== 41 passed, 1 warning in 3.67s ========================
```
**Result:** Exit Code 0. All 41 unit tests passed.

### 4.2 End-to-End Pipeline & Evaluation Execution
```bash
python -m src.pipeline run --stage all
```
**Runtime Metrics:**
- **Feature Engineering:** 64 features generated in 2.1s
- **Model Training:** Versioned model saved to `models/isolation_forest_20261020_1453d1cd.joblib`
- **Batch SHAP Computation:** 34,232 tenders processed in batches of 5,000 in 76.0s
- **Risk Scoring & Explanations:** 34,232 rows scored in 5.2s
- **Seed Stability Evaluation:** Mean Spearman rho = **0.9949**, Top-100 overlap = **85.77%**
- **Weight Sensitivity Evaluation:** Mean Spearman rho = **0.9810**, Top-100 retention = **87.0%**
- **Ground-Truth Benchmarking:** Handled unlabeled state gracefully ("not computable yet")
- **Feature Distribution Drift:** 0 / 18 features drifted (`STABLE`)
- **Total End-to-End Runtime:** 103.84s

### 4.3 Verification of Scored Output Schema
Inspected columns and sample SHAP outputs in `data/scored/tenders_scored.csv`:
```
Columns present (sample):
  - tender_id, ocid, source_tender_id, buyer_name
  - risk_score, risk_band, risk_level, red_flags
  - audit_explanation
  - shap_drivers (JSON array)
  - shap_driver_1_feature, shap_driver_1_magnitude, shap_driver_1_direction
  - shap_driver_2_feature, shap_driver_2_magnitude, shap_driver_2_direction
  - shap_driver_3_feature, shap_driver_3_magnitude, shap_driver_3_direction
```
Sample Auditor Explanation generated:
> *"Primary model risk indicators: Bidding Window Duration (Imputed), Number of Competing Tenderers. Single-bidder participation pattern on a high-value contract (₹300,742,000); Unusual timeline pattern: recorded bid opening date precedes publication date."*

---

## 5. Acceptance Criteria Checklist

| Acceptance Criteria | Requirement | Status | Evidence / Verification |
| :--- | :--- | :---: | :--- |
| **SHAP Driver Persistence** | `tenders_scored` has SHAP driver columns for all rows. | **MET** | Verified across all 34,232 rows in [tenders_scored.csv](file:///c:/MY_DATA/EDI_SEMV/data/scored/tenders_scored.csv). Columns: `shap_drivers`, `shap_driver_1_feature`, `shap_driver_1_magnitude`, `shap_driver_1_direction` (and drivers 2 and 3). |
| **Risk Band Column** | `risk_band` column (Low / Medium / High / Critical) with documented thresholds in config. | **MET** | Verified. Cutoffs documented in [config/pipeline.yaml](file:///c:/MY_DATA/EDI_SEMV/config/pipeline.yaml). Tested in [test_risk_band_mapping](file:///c:/MY_DATA/EDI_SEMV/tests/test_evaluation_and_shap.py). |
| **Language Compliance** | Rename wording in reports and rationales to "unusual pattern" / "risk indicator" language. | **MET** | Verified. All rationales describe risk indicators and unusual patterns; 0 instances of accusing named entities of fraud or corruption. |
| **Model Evaluation Module** | `src/ml/evaluate.py` covers seed stability, weight sensitivity, labels file, and drift checks. | **MET** | Built and executed via `src/ml/evaluate.py`. Tested in [tests/test_evaluation_and_shap.py](file:///c:/MY_DATA/EDI_SEMV/tests/test_evaluation_and_shap.py). |
| **Model Versioning** | Version model artifacts with date + config hash and record training config next to model. | **MET** | Model saved as `isolation_forest_20261020_1453d1cd.joblib` and `isolation_forest_20261020_1453d1cd_meta.json`. |
| **Test Suite Coverage** | Tests cover SHAP persistence, banding, and evaluation functions. | **MET** | 9 new tests added. All 41 pytest tests pass cleanly in 3.67s. |
| **Honest Limitations** | Report lists model limitations honestly, including fixed anomaly share by construction. | **MET** | Documented in Section 2 of this report and [docs/ml/model_evaluation_report.md](file:///c:/MY_DATA/EDI_SEMV/docs/ml/model_evaluation_report.md). |

---

## 6. What is Still Open for Future Phases

1. **Ground-Truth Label Population:** When official CAG audit reports or CVC vigilance dispositions are ingested, populate `data/labels/known_cases.csv` to calculate empirical precision and recall.
2. **Database Ingestion (PostgreSQL Loader):** Populate `sql/schema.sql` directly from `data/processed/*.csv`.
3. **Backend API Layer:** Implement a FastAPI service or Next.js route handlers exposing `/api/v1/tenders`, `/api/v1/buyers`, and `/api/v1/stats`.
4. **Frontend Integration:** Wire the Next.js UI to read the SHAP drivers directly from `tenders_scored.csv` or API to render dynamic waterfall attribution charts in the audit inspector.

---

Stopping now per Rule 8 to wait for your review before proceeding.
