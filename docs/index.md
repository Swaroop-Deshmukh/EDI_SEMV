# AI Public Procurement Auditor — Documentation Catalog

Welcome to the comprehensive technical documentation for the **AI Public Procurement Auditor (`EDI_SEMV`)**.

This catalog consolidates all forensic investigations, dataset profiling, architectural designs, data cleaning reports, and machine learning audit findings into a structured knowledge base.

---

## Documentation Sitemap

```
docs/
├── index.md                              # This document
├── architecture/
│   ├── schema_design.md                  # Relational schema design, entity definitions, DDL choices
│   └── dataset_relationships.md          # OCDS raw data joins, relational cardinality & keys
├── data/
│   ├── data_profile.md                   # Structural profiling across all 34,232 tender notices
│   ├── estimated_value_zero_analysis.md  # Deep dive into zero and missing contract values
│   ├── ted_worldbank_linkage_analysis.md # Cross-dataset linkage between Assam tenders & World Bank awards
│   ├── worldbank_contract_awards_profile.md # World Bank IPF schema definition and file status
│   └── worldbank_data_gap_analysis.md    # Investigation into full.jsonl OCDS structure
├── validation/
│   ├── cleaning_report.md                # Data cleaning, null standardization, and deduplication
│   ├── schema_validation_report.md       # PostgreSQL DDL type validation and constraint checks
│   └── final_validation_report.md        # Pre-ML dataset integrity validation
└── ml/
    ├── ml_audit_report.md                # Isolation Forest anomaly score distribution & audit findings
    └── model_evaluation_report.md        # Stability, sensitivity, benchmark & drift evaluation
```

---

## 1. System Architecture & Relational Design

- **[Schema Design Document](architecture/schema_design.md):**  
  Comprehensive documentation of the 9-table normalized PostgreSQL schema (`sql/schema.sql`). Covers buyers, tenders, items, bids, bidders, awards, contracts, invoices, and tender milestones.
- **[Dataset Relationships](architecture/dataset_relationships.md):**  
  Detailed analysis of the foreign key relationships between the four raw TED tables (`main.csv`, `tender_milestones.csv`, `tender_participationFee.csv`, `tender_documents.csv`) and their equivalence with OCDS releases.

---

## 2. Dataset Profiling & Gap Investigations

- **[Data Profiling Report](data/data_profile.md):**  
  Column-by-column profiling of the 34,232 Assam public procurement tenders (FY 2016–17 through FY 2021–22) totaling ₹1.02 Trillion in volume.
- **[Estimated Value Zero Analysis](data/estimated_value_zero_analysis.md):**  
  Domain investigation into the 2,410 tender records published with an estimated value of ₹0. Explains why ₹0 represents a missing placeholder rather than a genuine contract amount and validates conversion to `NULL`.
- **[TED $\longleftrightarrow$ World Bank Linkage Analysis](data/ted_worldbank_linkage_analysis.md):**  
  Linkage audit connecting Assam state e-procurement tenders to the World Bank Investment Project Financing (IPF) contract awards catalog using borrower reference numbers (STEP identifiers).
- **[World Bank Contract Awards Profile](data/worldbank_contract_awards_profile.md):**  
  Inspection of the external World Bank contract awards schema (291,007 rows) and documentation of available attributes (`supplier`, `contract_amount_usd`).
- **[World Bank Data Gap Analysis](data/worldbank_data_gap_analysis.md):**  
  Structural verification demonstrating that `full.jsonl` contains notice-stage tender releases identical to TED `main.csv` and does not provide vendor or award data.

---

## 3. Data Cleaning & Validation Suite

- **[Cleaning Pipeline Report](validation/cleaning_report.md):**  
  Summary of transformations applied by `src/cleaning/clean_ted.py`: column standardization, date parsing, categorical ENUM mapping, and UUID assignment.
- **[Schema Validation Report](validation/schema_validation_report.md):**  
  Pre-flight check of all CSV column data types, precision, and enum membership against `sql/schema.sql`.
- **[Final Validation Report](validation/final_validation_report.md):**  
  Integrity verification confirming 100% referential consistency, absence of orphan records, and readiness for feature engineering.

---

## 4. Machine Learning & Risk Scoring

- **[ML Pipeline Audit Report](ml/ml_audit_report.md):**  
  Runtime audit report generated after scoring the corpus. Documents the risk band distribution, top flagged red flags (`DATE_INVERSION_DETECTED`, `SINGLE_BIDDER`, `NEAR_STATUTORY_THRESHOLD`), top high-risk tenders, and procuring entity anomaly rankings.
- **[Model Evaluation & Measurability Report](ml/model_evaluation_report.md):**  
  Evaluation report documenting Isolation Forest statistical limitations, random seed stability across multiple runs, scoring weight sensitivity analysis, ground-truth benchmarking status, and feature distribution drift.

---

## 5. Database Architecture & Bulk Ingestion

- **[Phase 4 Database Implementation Report](phase_4_report.md):**  
  Architecture report covering PostgreSQL schema review, Alembic migrations, append-only audit log trigger, idempotent bulk loading, full-text search, and row-count reconciliation across 273,957 records.

---

## 6. Backend API Service

- **[Phase 5 Backend Service Report](phase_5_report.md):**  
  Service implementation report covering FastAPI endpoints under `/api/v1`, OpenAPI schema export, multi-dimensional filters, single tender scoring with Isolation Forest & SHAP, query latency benchmarks, and investigation workflows.

