# 07. Frontend Architecture & Next.js Guide

This document explains the architecture of the Next.js App Router frontend application, the component hierarchy, state management, internationalization (i18n), and how the API client connects to the FastAPI backend.

---

## 1. Directory Structure

The frontend application is located in [`frontend/`](file:///c:/MY_DATA/EDI_SEMV/frontend):

```
frontend/
├── package.json               # Next.js 16, React 19, Lucide-react, TailwindCSS 3, TanStack Query
├── tsconfig.json              # TypeScript path aliases (@/* -> src/*)
├── tailwind.config.js         # Color tokens (slate, emerald, amber, rose, indigo)
├── playwright.config.ts       # End-to-end browser testing configuration
├── src/
│   ├── app/                   # Next.js 16 App Router pages and layouts
│   │   ├── layout.tsx         # Root layout injecting AppShell, Providers, fonts
│   │   ├── globals.css        # Tailwind directives and custom scrollbar utilities
│   │   ├── page.tsx           # Primary executive overview portal / home dashboard
│   │   ├── login/             # Auditor authentication and credentials screen
│   │   ├── overview/          # Executive dashboard & risk KPI summary
│   │   ├── procurement/       # Tenders, bidding analysis, and contract detail
│   │   │   ├── contracts/     # Tenders exploration table
│   │   │   │   └── [id]/      # Detailed single-tender audit file with SHAP waterfall
│   │   │   ├── bids/          # Bid distribution & single-bidder intelligence
│   │   │   └── transactions/  # Line-item financial audit
│   │   ├── investigations/    # Case management & human-in-the-loop audit
│   │   │   ├── queue/         # Triaged pending investigations
│   │   │   ├── cases/         # Active investigation files
│   │   │   ├── create-case/   # Form to initiate a new case on a tender
│   │   │   └── [id]/          # Detailed investigation case file (notes, evidence, timeline)
│   │   ├── entities/          # Procuring entities and vendor dossiers
│   │   │   ├── buyers/        # Departmental risk rankings and spend profiles
│   │   │   └── vendors/       # Normalized vendor database and awardee tracking
│   │   ├── network/           # Phase 9 interactive vendor collusion graph
│   │   ├── evidence/          # Document and evidence vault
│   │   ├── reports/           # Generated PDF/CSV audit reports
│   │   ├── security/          # Security center, audit logs, and user roles
│   │   └── settings/          # System parameters and threshold adjustments
│   ├── components/            # Reusable UI component library
│   │   ├── layout/            # Navigation shell: Header, Sidebar, Breadcrumbs, Drawers
│   │   ├── common/            # Domain widgets: RiskBadge, NetworkGraph, Timeline, Modal
│   │   └── providers/         # Composite context wrapper (AuthProvider, LanguageProvider, CaseProvider)
│   ├── context/               # React Context state management
│   │   ├── AuthContext.tsx    # Current user, active role, JWT sync to localStorage
│   │   └── CaseContext.tsx    # Active cases cache and state management
│   ├── i18n/                  # Multilingual support (English, Hindi, Assamese)
│   │   ├── LanguageContext.tsx# Active locale state and persistence
│   │   └── translations.ts    # Key-value translation dictionaries
│   ├── api/                   # Backend communication layer
│   │   ├── client.ts          # Typed fetch-based HTTP API client with auth interceptors
│   │   ├── hooks.ts           # React hooks for API data queries (SWR-like pattern)
│   │   └── types.ts           # TypeScript interfaces matching backend Pydantic schemas
│   └── utils/                 # Formatting helpers (currency ₹ Cr/Lakh, dates, numbers)
```

---

## 2. Complete Page & Route Reference

Every page in `frontend/src/app/` is documented below with its route, role requirement, API dependencies, and primary components:

| Route Path | Page Title / Purpose | Backend API Called | Key Components Used | Source File |
|------------|----------------------|--------------------|---------------------|-------------|
| `/` | **Command Center / Executive Hub**<br>Aggregates top critical tenders, spend KPIs, risk distributions, and recent alerts. | `GET /api/v1/stats/overview`<br>`GET /api/v1/tenders?limit=5`<br>`GET /api/v1/investigations` | `AppShell`, `RiskBadge`, `StatusBadge`, `GlobalSearchModal` | [`app/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/page.tsx) |
| `/login` | **Auditor Login**<br>Provides credentials authentication and role-switching presets for audit simulation. | `POST /api/v1/auth/login` | Simple form, `AuthContext` | [`app/login/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/login/page.tsx) |
| `/overview` | **Risk KPI Overview**<br>High-level charts: Benford compliance, single-bidder rate, monthly spend trends. | `GET /api/v1/stats/overview` | `RiskBadge`, metric cards, spend chart | [`app/overview/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/overview/page.tsx) |
| `/procurement/contracts` | **Tenders Surveillance Grid**<br>Interactive data grid of 24,194 tenders with filtering by risk band, buyer, category, and date. | `GET /api/v1/tenders` | Search bar, filters, pagination table, `RiskBadge` | [`app/procurement/contracts/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/procurement/contracts/page.tsx) |
| `/procurement/contracts/[id]` | **Tender Forensic Audit Dossier**<br>Full forensic inspection: SHAP waterfall graph, auditor rationale, line items, awards, and instant case creation. | `GET /api/v1/tenders/{id}`<br>`POST /api/v1/scoring/score`<br>`POST /api/v1/labels` | SHAP bar visualizer, red flag badges, `Timeline`, `EvidencePanel` | [`app/procurement/contracts/[id]/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/procurement/contracts/[id]/page.tsx) |
| `/procurement/bids` | **Competition & Bidding Intelligence**<br>Tracks single-bidder tenders and analyzes procurement method distribution. | `GET /api/v1/tenders?is_single_bidder=1` | Filter tabs, competition distribution cards | [`app/procurement/bids/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/procurement/bids/page.tsx) |
| `/procurement/transactions` | **Procurement Financial Transactions**<br>Line-item payment tracking, milestone delivery records, and fiscal reconciliations. | `GET /api/v1/tenders` | Financial ledger table, currency formatter | [`app/procurement/transactions/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/procurement/transactions/page.tsx) |
| `/investigations/queue` | **Triage Investigation Queue**<br>Automated queue of unassigned high-risk and critical tenders waiting for case opening. | `GET /api/v1/tenders?risk_band=Critical` | Actionable queue list, one-click case creation modal | [`app/investigations/queue/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/investigations/queue/page.tsx) |
| `/investigations/cases` | **Active Investigation Registry**<br>Lists all formal investigation files, assigned auditors, and current status. | `GET /api/v1/investigations` | Status tabs (`Open`, `In Review`, `Escalated`, `Closed`), `StatusBadge` | [`app/investigations/cases/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/investigations/cases/page.tsx) |
| `/investigations/create-case`| **Open New Investigation**<br>Pre-filled form linking a flagged tender to an official case file. | `POST /api/v1/investigations` | Form with title, priority selector, narrative notes | [`app/investigations/create-case/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/investigations/create-case/page.tsx) |
| `/investigations/[id]` | **Case File Workspace**<br>Multi-tab investigation file: case notes, documentary evidence uploads, status escalation, and audit history. | `GET /api/v1/investigations/{id}`<br>`PATCH /api/v1/investigations/{id}`<br>`POST /api/v1/investigations/{id}/notes`<br>`POST /api/v1/investigations/{id}/evidence` | `Timeline`, `EvidencePanel`, Note input, Escalation modal | [`app/investigations/[id]/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/investigations/[id]/page.tsx) |
| `/entities/buyers` | **Procuring Departments Directory**<br>Directory of purchasing entities ranked by aggregate expenditure and risk profile. | `GET /api/v1/buyers` | Buyer table with spend bars, category tags, and risk averages | [`app/entities/buyers/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/entities/buyers/page.tsx) |
| `/entities/vendors` | **Normalized Vendor Registry**<br>Master database of contractors matched across World Bank awards and Assam tenders. | `GET /api/v1/network` | Vendor directory, contract win tally, total award volume | [`app/entities/vendors/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/entities/vendors/page.tsx) |
| `/network` | **Interactive Collusion Network Graph**<br>Visualizes relationships between vendors, tenders, shared phone numbers, and shared bank accounts. | `GET /api/v1/network` | `NetworkGraph` (HTML5 Canvas/SVG force-directed graph), Node inspector | [`app/network/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/network/page.tsx) |
| `/evidence/documents` | **Evidence & Document Repository**<br>Vault of tender notice PDFs, bid evaluation sheets, and auditor attachments. | `GET /api/v1/investigations` | File list, document preview modal | [`app/evidence/documents/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/evidence/documents/page.tsx) |
| `/reports/case-reports` | **Formal Audit Case Reports**<br>Generates exportable executive summaries for vigilance commissions and CAG inquiries. | `GET /api/v1/investigations` | Report generator, print preview | [`app/reports/case-reports/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/reports/case-reports/page.tsx) |
| `/security/audit-log` | **System Audit Trail**<br>Immutable, searchable record of every action taken within the platform. | `GET /api/v1/audit-log` | `AuditBanner`, paginated audit event log | [`app/security/audit-log/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/security/audit-log/page.tsx) |
| `/settings` | **Platform Parameters**<br>Displays pipeline thresholds, statutory windows, and backend configuration status. | `GET /api/v1/ready`<br>`GET /api/v1/labels/stats` | Pipeline parameter cards, retraining status indicator | [`app/settings/page.tsx`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/app/settings/page.tsx) |

---

## 3. Data Fetching & The API Client

### The Typed Client (`frontend/src/api/client.ts`)

All communication between the React frontend and the FastAPI backend flows through `apiClient`:
- **Base URL**: Defaults to `http://127.0.0.1:8000` (configurable via `NEXT_PUBLIC_API_URL`).
- **Auth Token Interceptor**: Automatically pulls `gov_auditor_token` from `localStorage` and adds `Authorization: Bearer <token>` to outbound requests.
- **Error Handling**: Throws custom `ApiError(status, message, code, details, requestId)`.
- **Offline / Mock Graceful Fallback**: If the backend is temporarily unreachable during local UI design, components degrade gracefully using fallback mock structures.

### Regenerating / Updating the Client

The TypeScript interfaces in [`frontend/src/api/types.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/api/types.ts) mirror the Pydantic schemas in [`backend/schemas/`](file:///c:/MY_DATA/EDI_SEMV/backend/schemas).

To sync types when backend models change:
1. Export OpenAPI JSON from the backend:
   ```bash
   python -c "from backend.main import export_openapi_schema; export_openapi_schema()"
   ```
2. Inspect or generate types using `openapi-typescript` (if installed) or update [`types.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/api/types.ts) to match the new fields.

---

## 4. State Management & Context Architecture

The frontend uses React Context for global state rather than heavy external libraries like Redux:

```
[Providers (frontend/src/components/providers/Providers.tsx)]
  ├── [LanguageProvider (frontend/src/i18n/LanguageContext.tsx)]
  │     Provides: locale ('en' | 'hi' | 'as'), setLocale(), t (translations dict)
  │
  ├── [AuthProvider (frontend/src/context/AuthContext.tsx)]
  │     Provides: currentUser, activeRole, switchRole(), login(), logout()
  │     Syncs role changes to localStorage and triggers backend JWT login
  │
  └── [CaseProvider (frontend/src/context/CaseContext.tsx)]
        Provides: active cases cache, optimistic case status updates
```

---

## 5. Multilingual Support (i18n)

The application provides native trilingual support tailored to Assam public procurement:
1. **English (`en`)**: Primary administrative and statutory language.
2. **Hindi (`hi`)**: Official Union language.
3. **Assamese (`as`)**: Official state language of Assam.

### How It Works

- In [`frontend/src/i18n/translations.ts`](file:///c:/MY_DATA/EDI_SEMV/frontend/src/i18n/translations.ts), terms are grouped by domain (`common`, `navigation`, `dashboard`, `tenders`, `investigations`).
- In components, consume via the `useTranslation()` hook:
  ```tsx
  import { useTranslation } from '@/i18n/LanguageContext';

  export function RiskHeader() {
    const { t } = useTranslation();
    return <h1>{t.dashboard.criticalRisk}</h1>;
  }
  ```
- Language preference is persisted across browser refreshes in `localStorage.getItem('gov_auditor_locale')`.

---

## Design System (December 2026 redesign)

- **Theme tokens** live in `src/styles/theme.css`. Tailwind colors (`slate-*`, `blue-*`, …) resolve to CSS variables, so existing classes re-theme automatically. `html.dark` (the default) switches the variable set. `src/lib/theme.ts` (`useTheme`) toggles and persists it; a pre-paint script in `layout.tsx` prevents a flash.
- **Semantic colors**: `canvas`, `surface`, `surface-2`, `line`, `ink`/`ink-2`/`ink-3`, `accent`, `accent-2`, and `risk-{low,medium,high,critical}`. Chart marks use `series-1` and `series-2`, which were checked for color-vision-deficiency separation in both themes. Do not reuse risk colors for data series.
- **Risk bands**: `src/lib/risk.ts` holds the label, icon and color of each band, plus the score cutoffs (75 / 55 / 30, kept in step with `config/pipeline.yaml`). Every risk display pairs color with an icon and text.
- **Components**: `.panel`, `.panel-glow`, `.btn`/`.btn-primary`/`.btn-ghost`, `.chip`, `.field`, `.eyebrow`, `.skeleton` in `globals.css`. Charts in `src/components/charts/` (single-series SVG with hover tooltips and a table view, and `RiskLadder`). The network explorer is `src/components/common/NetworkGraph.tsx` (a dependency-free, deterministic force layout).
- **Auth pages**: `/login` (credentials, demo personas, and SSO when it is configured) and `/login/sso` (the OIDC callback, which refuses a `state` this tab did not start).
