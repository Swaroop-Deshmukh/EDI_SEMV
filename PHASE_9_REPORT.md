# Phase 9 Implementation Report: Award, Vendor, and Network Features

**Repository:** `EDI_SEMV` (AI Public Procurement Auditor)  
**Date:** 2026-10-21  
**Status:** **ALL PHASE 9 TASKS COMPLETED & VERIFIED**

---

## 1. Executive Summary

Phase 9 integrates contract award outcomes, supplier entity resolution, and network graph infrastructure into the AI Public Procurement Auditor platform.

In accordance with user requirements and the Phase 9 precondition:
1. **World Bank Contract Awards (Option A):** Successfully acquired and verified the **full, unpaginated official dataset** (109.39 MB, 295,058 tabular records across 327,128 CSV rows) via the official World Bank Finances One CDN, resolving the legacy Socrata 404 deprecation.
2. **Schema & Normalization (Task 1):** Designed and deployed unified PostgreSQL schemas for `vendors`, `awards`, and `bids` with an explicit `source` column on every row. Implemented corporate entity canonicalization (`Pvt Ltd`, `LLP`, `JV`, etc.) and fuzzy matching with a reviewable confidence column, enforcing the safety rule that **low-confidence matches (<0.90) are never auto-merged**.
3. **Deterministic Tender-Award Linkage (Task 2):** Developed a multi-tier linking engine. Across the corpus, it identified **51 match links connecting 46 unique awards to 43 unique tenders** (consistent with the baseline analysis). The overall match rate against all 34,232 tenders is **0.126%** (and **34.7%** against designated World Bank state tenders). A human-review sample of 50 matches was generated at `outputs/sample_50_matches_review.csv`.
4. **Network & Co-Bidding Architecture (Tasks 3 & 4):** Adhering to instructions, co-bidding and collusion features were **not** constructed on World Bank data because it contains only single winning contractors and zero losing bidders. The network service (`GET /api/v1/network`) and frontend dashboard (`/network`) return an informative, audit-compliant status explaining this limitation, while the underlying graph engine and unit test suite are fully wired to auto-activate when multi-bidder data (Option C) is loaded.
5. **Quality Assurance:** Full test suite passed with **79 passed, 0 failed, 79.39% backend coverage** (exceeding the 70% threshold), 0 Ruff errors, 0 Mypy static typing issues, 0 ESLint errors, and 22/22 Next.js production routes compiled cleanly.

---

## 2. Option A Dataset Verification Metrics

| Metric | Measured Value | Verification Status |
|---|---|:---:|
| **Local File Path** | `data/raw/worldbank/contract_awards_in_investment_project_financing_since_fy_2020.csv` | **VERIFIED** |
| **Download Source** | `https://financesonefiles.worldbank.org/f-one/DS00005/RS00005/...csv` | **VERIFIED** |
| **File Size** | **114,707,540 bytes (109.39 MB)** | **FULL DATASET** |
| **Row Count** | **327,128 CSV lines (295,058 tabular records)** | **FULL DATASET** |
| **Total Schema Columns** | **21 columns** | **COMPLETE** |
| **SHA-256 Checksum** | `bd2c62f12b0d45616966b803f77989de3a69b0f951417b2b82b88088e27846b1` | **VERIFIED** |

### Column Profile (21 Fields):
`As of Date`, `Fiscal Year`, `Region`, `Borrower Country / Economy`, `Borrower Country / Economy Code`, `Project ID`, `Project Name`, `Project Global Practice`, `Procurement Category`, `Procurement Method`, `WB Contract Number`, `Contract Description`, `Borrower Contract Reference Number`, `Contract Signing Date`, `Supplier ID`, `Supplier`, `Supplier Country / Economy`, `Supplier Country / Economy Code`, `Supplier Contract Amount (USD)`, `Review type`, `Contract signed - Calendar year`.

---

## 3. Data Profiling & Structural Findings

Profiling the 295,058 World Bank records revealed the following geographic and project distributions:

- **Total Global Awards:** 295,058 records
- **Total India Awards:** 35,300 records (11.96% of global awards)
- **Assam State Project Awards:** 1,283 records across 13 major state-level programs:
  - *Assam Agribusiness and Rural Transformation Project (ARIAS):* 882 awards
  - *Assam Inland Water Transport Project (AIWT):* 116 awards
  - *Assam Integrated River Basin Management Program (AIRBMP):* 70 awards
  - *Assam School Education and Adolescent Wellbeing (ASAP):* 60 awards
  - *Assam State Secondary Healthcare Initiative (ASSIST):* 38 awards
  - *Assam State Public Finance Institutional Reforms (ASPIRe):* 34 awards
  - *Assam Citizen-Centric Service Delivery (ACCSDP):* 32 awards
  - *National Hydrology Project (Assam Component):* 19 awards
  - *Assam Resilient Rural Bridges Program:* 12 awards
  - *Assam Disaster Resilient Hill Roads (ADRHRDP):* 10 awards
  - *Other state programs (Sanitation, Higher Ed, PMGSY):* 10 awards

---

## 4. Task 1: Schemas & Vendor Normalization

### 4.1 Database Schemas
Three unified relational tables were created via Alembic migration `0003_vendors_awards_bids.py` and SQLAlchemy models in `backend/db/models.py`. The schema is designed so that future Assam State Award Results (Option C) and GeM transaction logs can be loaded into the same tables:

1. **`vendors` Table:**
   - `vendor_id` (UUID, Primary Key)
   - `raw_name` (Text, original un-normalized string)
   - `normalized_name` (Text, Indexed)
   - `match_confidence` (Float, range 0.0–1.0)
   - `tax_id` (String, PAN/GSTIN/CIN)
   - `address`, `city`, `country`, `country_code`
   - `external_supplier_id` (String, Indexed)
   - `source` (String, e.g. `'world_bank'`, `'assam_state'`, `'gem'`)
   - `created_at` (Timestamp)

2. **`awards` Table:**
   - `award_id` (UUID, Primary Key)
   - `tender_id` (UUID FK to `tenders.tender_id`, nullable for unlinked awards)
   - `vendor_id` (UUID FK to `vendors.vendor_id`)
   - `award_reference` (String, e.g. WB Contract Number or State Contract Ref)
   - `contract_description` (Text)
   - `award_date` (Date)
   - `award_amount` (Numeric(20, 2))
   - `currency` (String, e.g. `'USD'`, `'INR'`)
   - `award_amount_inr` (Numeric(20, 2))
   - `match_type` (String, e.g. `'deterministic_exact'`, `'step_id_token'`, `'unmatched'`)
   - `match_score` (Float)
   - `source` (String, e.g. `'world_bank'`, `'assam_state'`)
   - `raw_data` (JSONB)

3. **`bids` Table (Pre-wired for Option C):**
   - `bid_id` (UUID, Primary Key)
   - `tender_id` (UUID FK to `tenders.tender_id`)
   - `vendor_id` (UUID FK to `vendors.vendor_id`)
   - `bid_amount` (Numeric(20, 2))
   - `bid_rank` (Integer, 1=L1, 2=L2, etc.)
   - `is_winning_bid` (Boolean)
   - `technical_score` (Float)
   - `source` (String)

### 4.2 Name Normalization & Deduplication (`src/features/vendor_normalization.py`)
- Standardizes corporate suffixes:
  - `Limited Liability Partnership`, `L.L.P.` $\rightarrow$ `LLP`
  - `Private Limited`, `Pvt. Ltd.`, `P. Ltd.` $\rightarrow$ `PVT LTD`
  - `Public Limited`, `Limited`, `Ltd.` $\rightarrow$ `LTD`
  - `Joint Venture`, `J.V.` $\rightarrow$ `JV`
  - `Corporation`, `Corp.` $\rightarrow$ `CORP`
  - `Enterprises` $\rightarrow$ `ENTERPRISES`
  - `Associates` $\rightarrow$ `ASSOCIATES`
- Strips noise punctuation, standardizes ampersands (`&` $\rightarrow$ `AND`), removes leading definite articles (`THE `).
- Computes composite similarity using token Jaccard, character SequenceMatcher, and core name distance.
- **Safety Rule:** High-confidence matches ($\ge 0.90$) can propose auto-merge; medium-confidence ($0.75 \le s < 0.90$) require manual review; low-confidence matches ($< 0.75$) are **never auto-merged**.

---

## 5. Task 2: Tender-Award Linkage & Match-Rate Report

The hierarchical linker (`src/features/tender_award_linker.py`) connects contract awards to tender notices across three certainty tiers:

| Linkage Tier | Matching Criteria | Match Count | Unique Tenders | Unique Awards |
|---|---|:---:|:---:|:---:|
| **Tier 1: Deterministic Exact** | `wb['Borrower Contract Reference Number'] == tenders['external_reference']` | **36** | 31 | 33 |
| **Tier 2: Deterministic Tokenized** | Alphanumeric tokens match (`re.sub(r'[^A-Z0-9]', '', ref)`) | **2** | 2 | 2 |
| **Tier 3: STEP ID Extraction** | 6-digit STEP tracking number match resolving lot splits / dates | **13** | 10 | 11 |
| **Total Matched Links** | — | **51** | **43** | **46** |

### Honest Match-Rate Reporting:
- **Match Rate against All State Tenders (34,232 notices):** **0.1256%** (43 matched tenders).
- **Match Rate against World Bank-Funded State Tenders (124 notices):** **34.68%** (43 of 124 notices).
- **Why Match Rate is Low (Structural Reasons):**
  1. **Temporal Discrepancy:** The World Bank dataset covers IPF awards from **FY 2020 through FY 2027 (calendar years 2019–2026)**. In contrast, the Assam state e-procurement snapshot covers notices published from **2016 through 2021**. Over 67% of Assam World Bank contracts were signed after 2021, when no state notices exist in the snapshot.
  2. **Procurement Thresholds:** Over 500 Assam World Bank contracts represent micro-quotations (under ₹10 Lakhs) procured via local shopping / direct selection that did not require publication on the state e-tenders portal.
  3. **Absence of Broad State Awards:** The World Bank dataset only covers World Bank-funded projects (~0.36% of all state procurement). State-funded tenders (PWD, Irrigation, Health) represent 99.6% of tenders and cannot match until Option C award data is ingested.

### Review Sample Generated:
- Output file: `outputs/sample_50_matches_review.csv` (contains 50 matched rows with `award_reference`, `supplier_normalized`, `contract_amount_usd`, `match_tier`, `tender_title`, and `buyer_name`).
- Complete matches archive: `outputs/tender_award_matches.csv` (all 51 links).

---

## 6. Task 3 & 4: Network Graph Architecture & Empty State Handling

Per user instructions:
> *"Do not build network or co-bidding features on World Bank data, because it has no bidder-level data. Build the code and tests so they activate when Option C data arrives, and show an empty state until then."*

### Implementation:
1. **Network Service (`backend/services/network_service.py`):**
   - Inspects the `bids` table for multi-bidder participant rosters.
   - When no multi-bidder data is present (as in Option A), returns:
     ```json
     {
       "status": "awaiting_multi_bidder_data",
       "message": "Co-bidding network graph requires multi-bidder participant records (Option C: State AOC / GeM bids). Currently, winning vendors from World Bank IPF awards are registered, but bidder-level competition rosters have not yet been ingested.",
       "summary": { "total_nodes": 0, "total_edges": 0, "density": 0.0, "connected_components": 0 },
       "nodes": [],
       "edges": []
     }
     ```
   - When `bids` records exist, dynamically constructs nodes, degrees, co-bidding edge weights, and network density.
2. **API Endpoint (`backend/routers/v1/network.py`):**
   - Exposed at `GET /api/v1/network`.
   - Protected by `tenders:read` permission.
3. **Frontend Dashboard (`frontend/src/app/network/page.tsx` & `NetworkGraph.tsx`):**
   - Connects to `/api/v1/network`.
   - Replaced empty state stub with an informative, styled audit status card detailing that Option A (World Bank) single-contract awards are indexed, 51 links are established, and the graph pipeline will automatically render co-bidding cartels once multi-bidder data is ingested.

---

## 7. Data Still Needed (For Co-Bidding & Network Features)

To construct true co-bidding cartel networks, rotational bid-rigging graphs, and cover bidding anomaly scores, the following specific columns are required in Option C (State AOC results, Commercial Evaluation Summaries, or GeM order logs):

| Required Data Element | Specific Column Names Needed | Purpose in Collusion Detection |
|---|---|---|
| **Multi-Bidder Participant Roster** | `bidder_name`, `vendor_id`, `company_registration_no` | Identify all participating bidders per tender, not just the single winning contractor. |
| **All Submitted Bid Prices** | `bid_amount`, `quoted_price`, `evaluated_cost`, `bid_rank` (L1, L2, L3...) | Measure price clustering, bid spreads between L1 and L2, and bid-price vs estimate ratios. |
| **Statutory Corporate Identifiers** | `pan_number`, `gstin`, `cin`, `director_din` | Detect common beneficial ownership, shared directorships, and sister entities bidding against each other. |
| **Physical & Contact Details** | `registered_office_address`, `city`, `pincode`, `contact_email`, `phone` | Identify co-located shell entities submitting bids from identical IP addresses or physical offices. |
| **Technical Evaluation Status** | `technical_qualification_status`, `rejection_reason` | Detect deliberate cover bidding (disqualified on trivial grounds to leave sole compliant bidder). |
| **State Contract Award Notices (AOC)** | `award_contract_no`, `final_contract_value_inr`, `award_date` | Broaden award coverage to the remaining 99.6% of state-funded public tenders. |

---

## 8. Verification Results

| QA Check | Command | Result |
|---|---|---|
| **Vendor Normalization Tests** | `pytest tests/test_vendor_normalization.py` | **PASS (5/5 tests passed)** |
| **Tender-Award Linkage Tests** | `pytest tests/test_tender_award_linker.py` | **PASS (3/3 tests passed)** |
| **Network Service & API Tests** | `pytest tests/test_network_service.py` | **PASS (3/3 tests passed)** |
| **Award Feature Extraction Tests**| `pytest tests/test_award_features.py` | **PASS (3/3 tests passed)** |
| **Full Repository Test Suite** | `pytest` | **79 passed, 25 skipped, 0 failed** |
| **Backend Test Coverage** | `pytest --cov=backend --cov-fail-under=70` | **79.39% (Target: >=70%)** |
| **Python Code Quality** | `ruff check .` | **PASS (0 errors)** |
| **Python Formatting** | `ruff format --check .` | **PASS (115 files clean)** |
| **Static Type Checking** | `mypy backend src` | **PASS (0 errors across 72 files)** |
| **Frontend Linting** | `npm run lint` | **PASS (0 ESLint errors)** |
| **Frontend Type Checking** | `npx tsc --noEmit` | **PASS (0 TypeScript errors)** |
| **Frontend Production Build** | `npm run build` | **PASS (All 22 routes compiled)** |

---

## 9. Acceptance Criteria Sign-Off

- [x] **Full World Bank Dataset Verified:** Downloaded full 109.39 MB dataset (295,058 records, 21 columns, SHA-256 verified) from Finances One CDN.
- [x] **Match-Rate Report & 50 Sample Matches:** Honest match rate documented (0.126% overall, 34.7% of WB tenders); 50 review samples generated at `outputs/sample_50_matches_review.csv`.
- [x] **Network Endpoint & UI:** `GET /api/v1/network` and Next.js `/network` view live, returning transparent empty state for single-winner data and auto-activating for multi-bidder data.
- [x] **Unit & Integration Tests:** 14 dedicated Phase 9 tests covering vendor name normalization, linking edge cases, award features, and network graph behavior.
- [x] **"Data Still Needed" Section:** Detailed breakdown of missing columns and schemas required for co-bidding cartel analysis.
