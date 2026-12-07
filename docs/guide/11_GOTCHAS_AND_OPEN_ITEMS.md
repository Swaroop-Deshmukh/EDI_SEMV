# 11. Gotchas, Dead Code & Technical Debt

This document candidly details every inconsistency, dead dependency, fragile architectural assumption, dormant feature, and known vulnerability in the repository.

---

## 0. Resolved in the December 2026 hardening pass

| Item | Was | Now |
|---|---|---|
| Login | `/auth/login` never checked the password; any email containing "admin", or `requested_role: administrator`, returned an admin token. All user rows had `password_hash = "mock_hash"`. | Passwords verified against PBKDF2 hashes (`backend/services/user_service.py`). `requested_role` may only lower privilege. Demo accounts seeded only when `SEED_DEMO_USERS=true`. |
| SSO callback | `/auth/sso/callback` issued a senior-auditor token for any `code`. | Returns `501` until a real OIDC exchange exists. |
| JWT | Audience/issuer not verified; hardcoded default secret. | `aud`/`iss` verified. The API refuses to start in production with the dev secret, a `*` CORS origin, or demo seeding on (`validate_runtime_settings`). |
| Frontend session | `isAuthenticated` defaulted to `true`; typed password ignored; protected pages rendered without a session. | Session exists only after a verified login; `AppShell` redirects to `/login?next=…`; a 401 from the API ends the session. |
| Buyers page | Frontend `BuyerListItem` type did not match the API (`name` vs `buyer_name`, stats nested); the page threw on load. | Types mirror `backend/schemas/buyer.py`; page and global search fixed. |
| `red_flags` | Typed as `string[]` but the API returns a `"; "`-joined string with a `"NONE"` sentinel; `npm run build` failed on a type error and CSV export counted characters. | `parseRedFlags()` in `utils/adapters.ts` used everywhere. |
| Vendor registry | 9,609 vendors and 24,194 awards were loaded but no API or page exposed them. | `GET /api/v1/vendors`, `GET /api/v1/vendors/{id}`, and the list and profile pages. |
| Security Center | Showed invented values ("JWT-SEC-8842", "TLS 1.3", "SHA-256 Verified"). | Shows the real token expiry, the role and permissions the server verified, and the audit log's append-only trigger. |
| Dependencies | `next-intl` unused; `jspdf` 2.x pulled a vulnerable `dompurify`; Next 14 carried open advisories. | `next-intl` removed; `jspdf` 4.x; **Next 16.5 + React 19**, ESLint 9 flat config. `npm audit --omit=dev` reports 0 vulnerabilities. |
| Government SSO | Callback returned `501`. | Real OIDC authorization-code flow (`backend/core/oidc.py`): signed `state` carrying a nonce, ID token verified against the provider JWKS (signature, `iss`, `aud`, `exp`, nonce, `email_verified`). Only users already provisioned and active may sign in; the role comes from the database. Enabled when all `OIDC_*` settings are set. Frontend: `/login` button and `/login/sso` callback page with a per-tab state check. |
| Rate limiting | In-memory per process. | `backend/core/rate_limit.py`: Redis fixed-window counter shared by all workers (`REDIS_URL`), falling back to in-memory if Redis is unreachable. Docker Compose runs Redis. |
| Relationship network | Empty unless bid rosters were loaded. | `mode=co_award` builds a vendor–project graph from World Bank awards (repeat winners). `auto` uses co-bidding when bids exist. Placeholder supplier names such as "INDIVIDUAL CONSULTANT" are excluded. Interactive force-directed explorer on `/network`. |
| Overview KPIs | Hard-coded fallback numbers shown while loading or on error. | Skeletons while loading; an "API unreachable" chip on error. |
| E2E tests | Depended on database state (an existing case or disposition). | `e2e.spec.ts` picks a tender with no investigation through the API; the demo-flow spec accepts an already-recorded disposition. |
| Tender↔award link count | Docs cited 2,158 links. | The database has **46** awards with a `tender_id` (62 candidate matches in the linker output). Figures below are corrected. |

**Still open:** the frontend still uses Tailwind 3 (v4 migration not started). Vendor-level tender links are sparse (46), so vendor risk cannot yet be joined to tender risk at scale.

## 1. Summary of Items by Severity

| Category | Severity | Item Description | Impact & Remediation |
|----------|----------|------------------|----------------------|
| **Security / npm** | **RESOLVED** | Next.js 14.2.24 CVEs (GHSA-p293-qw3h-jr36, GHSA-9g9p-9gw9-jx7f) | Next.js 14 contains known DoS and SSRF vulnerabilities in Edge runtime and Image Optimizer. Updating via `npm audit fix --force` attempts to install Next 16 (breaking change). **Resolved**: upgraded to Next 16.5 / React 19 (see section 0). |
| **Security / npm** | **HIGH** | `jspdf` bundled `dompurify` CVEs (GHSA-crv5-9vww-q3g8) | Client-side PDF generation pulls an older version of `dompurify` with HTML sanitization bypasses. **Remediation**: Update `jspdf` to `^4.2.1` or isolate PDF rendering. |
| **Dead Code** | **MEDIUM** | `next-intl` declared in `package.json` but unused | `next-intl` has moderate vulnerabilities (open redirect GHSA-8f24-v5vv-gm5j) and is **never imported** in `frontend/src`. The UI uses custom `LanguageContext.tsx`. **Remediation**: Run `npm uninstall next-intl` inside `frontend/`. |
| **Dormant Feature** | **LOW (By Design)** | Phase 10 Supervised Retraining Feedback Loop | `src/ml/retrain.py` intentionally refuses to execute if fewer than 200 verified labels exist. **Impact**: Running `python -m src.ml.retrain` exits with code 1. This is an intentional safeguard against overfitting, not a bug. |
| **Data Integrity** | **MEDIUM** | 4,000+ Inverted Dates in Raw Tender Records | Tender notices where `bid_opening_date` chronologically precedes `date_published`. **Handled**: Flagged as `date_inversion_flag = 1`, raw window replaced with `NaN`, and imputed to median ($14.0$). |
| **Data Coverage** | **LOW** | 24,194 Assam Tenders vs 35,300 World Bank Awards Gap | Users often assume all 35,300 WB awards should match Assam tenders. In reality, WB awards cover all 28 Indian states from 2020 to 2026. Only ~2,000 awards are Assam-specific. |
| **Data Anomaly** | **LOW** | Zero-Value Tenders (~3,100 records) | Procuring entities enter ₹0 estimates for rate-contract, concession, or auction tenders. **Handled**: Log value becomes 0, Benford first-digit is NaN, and buyer Z-score defaults to 0. |
| **Architecture** | **RESOLVED** | In-Memory Sliding-Window Rate Limiting | `InMemoryRateLimitMiddleware` stores IP timestamps in Python memory. In a multi-worker or multi-container cluster, limits are not shared across workers. **Resolved**: Redis-backed limiter (`backend/core/rate_limit.py`) when `REDIS_URL` is set. |

---

## 2. Deep Dive: npm Audit Vulnerability Analysis

> **Historical.** This section records the audit before the December 2026 upgrade. On Next 16.5 / React 19, `npm audit --omit=dev` reports 0 vulnerabilities.

A fresh run of `npm audit` inside `frontend/` reports:
```
15 vulnerabilities (4 moderate, 9 high, 2 critical)
```

### Critical Vulnerabilities in Next.js 14.2.24
- **Advisories**: [GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36), [GHSA-9g9p-9gw9-jx7f](https://github.com/advisories/GHSA-9g9p-9gw9-jx7f), [GHSA-ffhc-5mcf-pf4q](https://github.com/advisories/GHSA-ffhc-5mcf-pf4q).
- **Vulnerability**: Remote Code Execution (RCE) on Windows-hosted servers when using specific image routes, and Server Actions DoS.
- **Why Not Blindly Force-Upgrading?**: Running `npm audit fix --force` upgrades the application to **Next.js 16.4.2** and **TailwindCSS 4.x**, which causes major breaking changes to App Router layout APIs and PostCSS plugins.
- **Safe Fix**: Update strictly within the Next.js 14 patch train:
  ```bash
  cd frontend
  npm install next@14.2.35 --save-exact
  ```

### Dead Dependency: `next-intl`
- Declared in `frontend/package.json`: `"next-intl": "^3.26.5"`.
- Verification search across `frontend/src`:
  ```bash
  Select-String -Path "frontend/src/**/*.{ts,tsx}" -Pattern "next-intl"
  # Output: 0 matches found!
  ```
- All translations are handled natively by `frontend/src/i18n/LanguageContext.tsx` and `translations.ts`.
- **Action**: Safely remove `next-intl` to eliminate 2 moderate advisories immediately:
  ```bash
  cd frontend && npm uninstall next-intl
  ```

---

## 3. Data Gotchas & Edge Cases

### A. The Inverted Date Phenomenon

In the raw Assam OCDS dataset, roughly **17% of records** (~4,100 tenders) exhibit an inverted timeline where `bid_opening_date` is earlier than `date_published`:

```
Example:
  date_published   = 2023-08-15 10:00:00
  bid_opening_date = 2023-08-10 14:00:00   <-- 5 days BEFORE publication!
```

**Why this happened**: In many district offices, tender notices were prepared and opened locally on paper or offline, and official data entry clerks uploaded the records to the e-procurement portal retroactively weeks later.

**How the pipeline handles it**:
1. It does **NOT** clip the negative window to `0.0`. Clipping to 0 would falsely classify these tenders as "extremely rushed 0-day submission windows".
2. It sets `date_inversion_flag = 1`.
3. It sets `submission_window_days = NaN`.
4. It penalizes the tender with **30 rule points** under the Timing sub-pillar in `src/ml/risk_scorer.py`.
5. For model feature matrices, it imputes the window to the dataset median ($14.0$).

### B. The 24,194 Tenders vs 35,300 World Bank Awards Discrepancy

A common point of confusion for new developers is why only **46 awards** carry a `tender_id` (`SELECT count(*) FROM awards WHERE tender_id IS NOT NULL`). Earlier versions of this guide cited 2,158; that figure is not supported by the data.

- **`data/raw/worldbank/...csv`** contains **35,300 rows**. However, this dataset covers **all World Bank Investment Project Financing (IPF) contracts across all 28 states of India** (Uttar Pradesh, Maharashtra, Tamil Nadu, Assam, etc.) from FY 2020 through FY 2026.
- The state of Assam represents approximately **6.8%** of the national World Bank contract volume (~2,400 contracts).
- The linker (`src/features/tender_award_linker.py`) uses strict title/buyer/date matching to avoid false links, and finds 62 candidate pairs, of which 46 are loaded. Most awards belong to other Indian states, or to World Bank procurement that never appears on the Assam state portal, so they legitimately have no counterpart.

---

## 4. Fragile Spots & Architectural Limitations

### 1. Rate Limiting Backend
- **Location**: `backend/core/rate_limit.py`, used by `RateLimitMiddleware` in `backend/core/middleware.py`.
- **Gotcha**: without `REDIS_URL`, or when Redis is down, each worker counts separately (a warning is logged once). Set `REDIS_URL` for any multi-worker or multi-replica deployment.

### 2. Frontend Role-Switching Simulation
- **Location**: [`frontend/src/context/AuthContext.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/context/AuthContext.tsx).
- **Behavior**: To allow auditors and reviewers to quickly evaluate different personas, the header includes a role switcher that swaps client state and syncs with backend token endpoints.
- **Gotcha**: Client-side state changes in React alone do **NOT** bypass backend security. If an auditor tries to call `/api/v1/investigations/{id}` with an `escalate` patch using an `auditor` role token, the backend will strictly return `HTTP 403 Forbidden`. The server-side RBAC dependency in `backend/core/rbac.py` is always authoritative.

### 3. Model Pre-Loading at Startup
- **Location**: [`backend/main.py`](file:///c:/MY_DATA/EDI_SEMV/backend/main.py) (`lifespan()` hook).
- **Behavior**: The backend attempts to pre-load `models/isolation_forest.joblib` into memory when Uvicorn boots up.
- **Gotcha**: If the application is started in a completely fresh directory where `models/isolation_forest.joblib` does not yet exist, a warning is logged:
  ```
  Model could not be pre-loaded at startup: [Errno 2] No such file or directory: 'models/isolation_forest.joblib'
  ```
  The server will still boot cleanly and answer `/health` and basic queries, but calling `/api/v1/scoring/score` will return an error until the initial pipeline job executes.
