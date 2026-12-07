# AI Public Procurement Auditor — ML Pipeline Audit Report

**Generated:** 2026-10-20 13:31:15  
**Total Records Analyzed:** 34,232  
**Total Contract Volume Analyzed:** ₹1,022,238,626,887.00  
**Execution Runtime:** 86.91 seconds  

---

## 1. Executive Summary & Risk Band Distribution

| Risk Band | Score Range | Tender Count | % of Tenders | Total Value (INR) | % of Total Value |
|---|---|---|---|---|---|
| **Critical** | 75.0 – 100.0 | 1 | 0.0% | ₹3,000,000,000.00 | 0.3% |
| **High** | 55.0 – 74.9 | 117 | 0.3% | ₹21,384,084,859.00 | 2.1% |
| **Medium** | 30.0 – 54.9 | 5,297 | 15.5% | ₹391,648,605,751.00 | 38.3% |
| **Low** | 0.0 – 29.9 | 28,817 | 84.2% | ₹606,205,936,277.00 | 59.3% |

---

## 2. Top Red Flag Indicators Detected

| Red Flag Indicator | Occurrences | % of Total Tenders | Description |
|---|---|---|---|
| `DATE_INVERSION_DETECTED` | 10,197 | 29.8% | Unusual procurement pattern |
| `WEEKEND_PUBLICATION` | 6,541 | 19.1% | Unusual procurement pattern |
| `NEAR_STATUTORY_THRESHOLD` | 3,742 | 10.9% | Unusual procurement pattern |
| `POTENTIAL_CONTRACT_SPLITTING` | 3,685 | 10.8% | Unusual procurement pattern |
| `SINGLE_BIDDER` | 2,928 | 8.6% | Unusual procurement pattern |
| `RUSHED_SUBMISSION_WINDOW` | 1,319 | 3.9% | Unusual procurement pattern |
| `HIGH_VALUE_SINGLE_BIDDER` | 1,104 | 3.2% | Unusual procurement pattern |
| `ABNORMAL_HIGH_VALUE_FOR_BUYER` | 504 | 1.5% | Unusual procurement pattern |
| `ZERO_BIDDERS` | 279 | 0.8% | Unusual procurement pattern |
| `BENFORD_LAW_DEVIATION` | 195 | 0.6% | Unusual procurement pattern |

---

## 3. Top 10 Highest Risk Tenders Requiring Immediate Audit

| Rank | Tender ID / OCID | Buyer Department | Estimated Value (INR) | Bidders | Window (Days) | Risk Score | Risk Band | Primary Risk Indicator |
|---|---|---|---|---|---|---|---|---|
| 1 | `2020_NHM_17330_1` | National Health Mission | ₹3,000,000,000 | 1 | 3.1 | **80.5** | `Critical` | Primary model risk indicators: Rushed Submission Window (< 7 Days), Single Bidder Participation Indi... |
| 2 | `2019_ID_14136_1` | Irrigation Department | ₹217,693,000 | 1 | NULL (Inverted) | **70.5** | `High` | Primary model risk indicators: Single Bidder Participation Indicator, Single Bidder on High-Value Te... |
| 3 | `2018_PWBNH_10271_1` | Public Works Building And Nh D | ₹519,398,532 | 1 | 263.1 | **69.4** | `High` | Primary model risk indicators: Single Bidder Participation Indicator, Multiple Same-Category Tenders... |
| 4 | `2021_PWD_21337_1` | Public Works Roads Department | ₹33,721,000 | 1 | 2.9 | **68.5** | `High` | Primary model risk indicators: Rushed Submission Window (< 7 Days), Single Bidder Participation Indi... |
| 5 | `2018_PWD_9258_1` | Public Works Roads Department | ₹12,770,000 | 1 | NULL (Inverted) | **67.7** | `High` | Primary model risk indicators: Multiple Same-Category Tenders by Buyer in Rolling Window, Single Bid... |
| 6 | `2018_WPTBC_7490_3` | Welfare Of Plain Tribes And Ba | ₹76,719,030 | 1 | NULL (Inverted) | **67.0** | `High` | Primary model risk indicators: Single Bidder on High-Value Tender (>= ₹1 Cr), Single Bidder Particip... |
| 7 | `2020_PWBNH_19687_1` | Public Works Building And Nh D | ₹3,804,900,000 | 1 | 12.9 | **66.8** | `High` | Primary model risk indicators: Single Bidder on High-Value Tender (>= ₹1 Cr), Single Bidder Particip... |
| 8 | `2020_CD_17932_1` | Cooperation Department | ₹20,000,000 | 1 | NULL (Inverted) | **66.7** | `High` | Primary model risk indicators: Single Bidder Participation Indicator, Single Bidder on High-Value Te... |
| 9 | `2018_DoWR_5168_2` | Department Of Water Resources | ₹14,492,585 | 1 | 5.8 | **66.4** | `High` | Primary model risk indicators: Rushed Submission Window (< 7 Days), Single Bidder Participation Indi... |
| 10 | `2019_PWD_14215_5` | Public Works Roads Department | ₹16,376,802 | 1 | 6.2 | **65.7** | `High` | Primary model risk indicators: Rushed Submission Window (< 7 Days), Single Bidder Participation Indi... |

---

## 4. Top Procuring Entities with Highest Anomaly Rates (Min 50 Tenders)

| Procuring Department | Total Tenders | High/Critical Count | Anomaly Rate (%) | Total Spend (INR) |
|---|---|---|---|---|
| Directorate Of Sports And Youth Welfare  | 103 | 2 | **1.9%** | ₹675,074,511 |
| Finance Department - World Bank Tenders | 53 | 1 | **1.9%** | ₹933,755,000 |
| Public Works Building And Nh Department | 2,357 | 27 | **1.1%** | ₹230,474,691,141 |
| Public Health Engineering Department | 610 | 6 | **1.0%** | ₹11,875,641,088 |
| Health And Family Welfare Department | 718 | 7 | **1.0%** | ₹12,101,308,338 |
| Pr. Chief Conservator Of Forest And Head | 244 | 2 | **0.8%** | ₹1,580,854,773 |
| Urban Development Department | 462 | 2 | **0.4%** | ₹28,319,185,846 |
| Cooperation Department | 236 | 1 | **0.4%** | ₹4,647,949,362 |
| Public Works Roads Department | 10,724 | 43 | **0.4%** | ₹278,028,859,121 |
| Guwahati Municipal Corporation | 878 | 3 | **0.3%** | ₹9,650,940,574 |

---

## 5. Model & Architecture Specifications

- **Model Architecture**: Unsupervised Isolation Forest (`n_estimators=200`, `contamination=0.05`) with SHAP TreeExplainer feature attributions.
- **Explainable AI**: Top 3 SHAP drivers (feature name, direction, magnitude) persisted per tender in `data/scored/tenders_scored.csv`.
- **Model Artifacts**: Versioned under `models/` with configuration metadata descriptor.