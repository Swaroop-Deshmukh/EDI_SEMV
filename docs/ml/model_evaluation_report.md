# AI Public Procurement Auditor — Model Evaluation & Measurability Report

## 1. Executive Summary

- **Seed Stability Status**: High Stability (Mean Spearman Rho: 0.9949, Mean Top-100 Jaccard Overlap: 85.8%)
- **Weight Sensitivity Status**: Robust to Weighting (Mean Spearman Rho: 0.9810, Mean Top-100 Retention: 87.0%)
- **Ground-Truth Label Benchmark**: NOT COMPUTABLE YET (No ground-truth labels file was found. Created template at C:\MY_DATA\EDI_SEMV\data\labels\known_cases.csv)
- **Feature Distribution Drift**: STABLE (0 drifting features in baseline verification)

---

## 2. Model Limitations & Honest Assessment

> [!IMPORTANT]
> **Known Statistical Limitations of the Isolation Forest Component:**
> 1. **Fixed Anomaly Share by Construction**: By defining `contamination=0.05`, Isolation Forest mathematically partitions exactly the top 5% of multidimensional observations as anomalies, regardless of whether 1% or 20% of tenders actually have procedural issues in reality.
> 2. **Unsupervised Heuristic Proxy**: Without confirmed ground-truth fraud convictions, anomaly scores represent *unusualness relative to the corpus*, not proof of malfeasance. Every flagged tender requires human auditor corroboration.
> 3. **Curse of Extreme Outliers**: A small number of legitimate high-value infrastructure projects (e.g. ₹300 Cr hospitals or river bridges) can pull high anomaly scores purely due to contract magnitude.

---

## 3. Seed Stability & Reproducibility Matrix

| Comparison Pair | Spearman Rank Correlation | Top-100 Jaccard Overlap (%) |
|---|---|---|
| `seed_42_vs_seed_123` | 0.9941 | 85.2% |
| `seed_42_vs_seed_999` | 0.9944 | 86.9% |
| `seed_123_vs_seed_999` | 0.9963 | 85.2% |

**Consensus Flagged Tenders**: 90 tenders are ranked in the Top 100 across all 3 tested random seeds.

---

## 4. Scoring Weight Sensitivity Analysis

| Weight Scenario | Model Wt | Proc Wt | Timing Wt | Forensic Wt | Spearman Rho to Baseline | Top-100 Retention (%) |
|---|---|---|---|---|---|---|
| `model_heavy` | 0.50 | 0.20 | 0.15 | 0.15 | 0.9871 | 84.0% |
| `rule_heavy` | 0.20 | 0.30 | 0.25 | 0.25 | 0.9785 | 93.0% |
| `equal_weight` | 0.25 | 0.25 | 0.25 | 0.25 | 0.9886 | 94.0% |
| `timing_focused` | 0.25 | 0.20 | 0.35 | 0.20 | 0.9697 | 77.0% |

---

## 5. Ground-Truth Benchmarking Status

- **Labels File**: `C:\MY_DATA\EDI_SEMV\data\labels\known_cases.csv`
- **Precision**: not computable yet
- **Recall**: not computable yet
- **F1 Score**: not computable yet
- **Matched Labeled Cases**: 0

> [!NOTE]
> When ground-truth vigilance enquiry or CAG audit outcomes are provided, precision and recall will be automatically evaluated at the standard risk threshold.