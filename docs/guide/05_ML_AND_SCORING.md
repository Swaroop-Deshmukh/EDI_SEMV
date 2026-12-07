# 05. Machine Learning, Feature Engineering & Risk Scoring

This document provides a deep, transparent breakdown of how tenders are transformed into statistical features, how anomaly detection algorithms identify suspicious patterns, and how composite risk scores are assigned.

---

## 1. High-Level Scoring Architecture

The AI Procurement Auditor combines **unsupervised machine learning** with **statutory procurement rules** and **forensic accounting algorithms**. Rather than relying solely on a black-box model, it balances statistical outliers with hard legal mandates from India's General Financial Rules (GFR).

```
+-------------------------------------------------------------------------------+
|                           Raw Tender Attributes                               |
|        (estimated_value, dates, buyer_id, category, stage, tenderers)         |
+-------------------------------------------------------------------------------+
                                        |
                                        v
+-------------------------------------------------------------------------------+
|                 Feature Engineering (src/features/build_features.py)          |
|  - Log value & Z-scores         - Timing & Window flags                       |
|  - Benford 1st digit dev        - Contract splitting (threshold proximity)    |
|  - Post-opening bidder metrics  - Procurement method risk weights             |
+-------------------------------------------------------------------------------+
         |                                           |
         v                                           v
+-----------------------------------+   +---------------------------------------+
|  Isolation Forest (Unsupervised)  |   |   Rule & Forensic Heuristic Scores    |
|  (src/ml/train_models.py)         |   |   (src/ml/risk_scorer.py)             |
|                                   |   |                                       |
|  - 200 Isolation Trees            |   |   1. Competition Pillar (0 - 100)     |
|  - RobustScaler normalization     |   |   2. Timing Pillar (0 - 100)          |
|  - Anomaly Score: 0.0 to 1.0      |   |   3. Forensic & Splitting (0 - 100)   |
+-----------------------------------+   +---------------------------------------+
         |                                           |
         +--------------------+----------------------+
                              |
                              v
+-------------------------------------------------------------------------------+
|                   Composite Risk Scorer (src/ml/risk_scorer.py)               |
|                                                                               |
|  Weighted Formula (config/pipeline.yaml):                                     |
|    Overall Risk = 0.35 * ML + 0.25 * Competition + 0.20 * Timing + 0.20 * Forensics|
|                                                                               |
|  Risk Bands:                                                                  |
|    - Critical : >= 75.0                                                       |
|    - High     : 55.0 - 74.9                                                   |
|    - Medium   : 30.0 - 54.9                                                   |
|    - Low      : < 30.0                                                        |
+-------------------------------------------------------------------------------+
                              |
                              v
+-------------------------------------------------------------------------------+
|                    Explainability Engine (src/ml/explainability.py)           |
|                                                                               |
|  - TreeExplainer SHAP Values: Top 3 positive/negative anomaly drivers         |
|  - Dynamic Plain-Language Rationale: Human-readable auditor bullet points     |
|  - Deterministic Red Flag Tags: SINGLE_BIDDER, DATE_INVERSION, etc.           |
+-------------------------------------------------------------------------------+
```

---

## 2. Feature Engineering: The 18 Core Features

All features are extracted in [`src/features/build_features.py`](file:///c:/MY_DATA/EDI_SEMV/src/features/build_features.py) via `extract_all_features()`. The 18 features used in the unsupervised model matrix (`MODEL_FEATURES`) are:

| # | Feature Column Name | Formula / Derivation | Why It Exists & Forensic Justification |
|---|---------------------|----------------------|----------------------------------------|
| 1 | `log_estimated_value` | $\log_{10}(\max(\text{estimated\_value}, 0) + 1.0)$ | Procurement values span from ₹1,000 to ₹10,000,000,000+. Log transformation compresses this power-law distribution so extreme contracts do not skew trees. |
| 2 | `submission_window_days_imputed` | $(\text{bid\_opening\_date} - \text{date\_published}) \div 86400$. Inverted/missing imputed to dataset median ($14.0$). | Captures the time vendors had to prepare bids. Unusually short windows point to predetermined winners. |
| 3 | `date_inversion_flag` | $1 \text{ if } (\text{bid\_opening} < \text{published}) \text{ else } 0$ | Data corruption or retroactive tender creation where bids were opened before the tender was officially published. |
| 4 | `duration_days_clean` | Cleaned execution period in days; fallback to statutory default ($30.0$). | Unusually short or lengthy project durations signal unrealistic contract scopes or stalled delivery. |
| 5 | `buyer_value_zscore` | $\frac{\log_{10}(V) - \text{median}(\log_{10}(V_{\text{buyer}}))}{\text{std}(\log_{10}(V_{\text{buyer}}))}$, clipped to $[-3.0, 5.0]$. | Measures how abnormal this contract size is for this specific purchasing department. |
| 6 | `category_value_zscore` | $\frac{\log_{10}(V) - \text{median}(\log_{10}(V_{\text{category}}))}{\text{std}(\log_{10}(V_{\text{category}}))}$, clipped to $[-3.0, 5.0]$. | Measures how abnormal this contract size is compared to other contracts in the same category (e.g. Civil Works). |
| 7 | `num_tenderers_clean` | Valid bidder count; missing values imputed to dataset median ($3.0$). | Core indicator of competitive health. Zero or single bidders suggest tailored specifications or cartels. |
| 8 | `bidder_intensity_ratio` | $\frac{\text{num\_tenderers\_clean} + 1.0}{\log_{10}(\text{clean\_estimated\_value}) + 1.0}$ | Normalized competition density. Large contracts should attract more bidders; a massive contract with low intensity is suspicious. |
| 9 | `method_risk_weight` | Single/Direct: `0.8`, Limited: `0.5`, Auction: `0.3`, Open: `0.1`, Other: `0.2`. | Procedural risk based on the procurement method. Direct nomination is inherently higher risk than public e-tendering. |
| 10 | `benford_anomaly_score` | Normalized $0.0 - 1.0$ composite combining digit frequency deviation and buyer MAD. | Detects psychological number fabrication in estimated values (budget padding or fabricated estimates). |
| 11 | `splitting_risk_score` | $0.5 \cdot \text{is\_threshold} + 0.3 \cdot \text{burst} + 0.2 \cdot (\text{is\_threshold} \cdot \text{burst})$. | Identifies intentional contract splitting ("smurfing") to stay under statutory delegation limits. |
| 12 | `is_single_bidder` | $1 \text{ if (post-opening stage and tenderers} == 1) \text{ else } 0$. | Flags lack of competition. Strictly gated to post-opening stages so active bidding tenders are not penalized. |
| 13 | `is_rushed_submission` | $1 \text{ if } (\text{window} < 7.0 \text{ days and valid}) \text{ else } 0$. | Rushed bidding windows (under 1 week) violate basic competitive standards. |
| 14 | `is_extremely_short_submission` | $1 \text{ if } (\text{window} < 3.0 \text{ days and valid}) \text{ else } 0$. | Extreme red flag. Tenderers cannot prepare compliant technical and financial bids within 72 hours. |
| 15 | `high_value_single_bidder` | $\text{is\_single\_bidder} \times \mathbf{1}_{(\text{value} \ge 10,000,000)}$. | Single-bidder contracts valued above ₹1 Crore carry severe financial risk to the exchequer. |
| 16 | `is_published_weekend` | $1 \text{ if } \text{published\_dayofweek} \ge 5 \text{ else } 0$. | "Friday night / weekend dumping" tactic to minimize public scrutiny and competitor awareness. |
| 17 | `near_threshold_flag` | $1 \text{ if value is within 10\% immediately below statutory threshold}$. | Identifies contracts hovering at ₹4.9 Lakhs (under 5L cutoff), ₹24.5 Lakhs (under 25L), or ₹98 Lakhs (under 1 Cr). |
| 18 | `buyer_same_cat_recent_count` | Count of tenders by same buyer in same category within $\pm 14$ days. | Clustered purchasing bursts in the same category indicate chopped work orders. |

---

## 3. Forensic Algorithms in Depth

### A. Benford's Law Analysis (`src/features/benford.py`)

Benford's Law describes the natural statistical distribution of the first leading digit in naturally occurring numerical datasets. According to Benford's distribution:

$$P(d) = \log_{10}\left(1 + \frac{1}{d}\right), \quad d \in \{1, 2, \dots, 9\}$$

- Digit `1` naturally occurs **30.1%** of the time.
- Digit `9` occurs only **4.6%** of the time.

In [`src/features/benford.py`](file:///c:/MY_DATA/EDI_SEMV/src/features/benford.py):
1. **First Digit Extraction**: `extract_first_digit(val)` strips leading zeros and decimal formatting to obtain the leading non-zero digit.
2. **Suspicious Round Numbers**: `is_suspicious_round_number(val)` flags exact multiples of ₹100,000 or ₹1,000,000. In procurement, repeated clean round numbers often signify estimated budgets that were "plucked from thin air" without itemized DPR (Detailed Project Report) estimates.
3. **Buyer-Level Mean Absolute Deviation (MAD)**: For buyers with $\ge 15$ tenders (`min_sample`), we compute:
   $$\text{MAD} = \frac{1}{9} \sum_{d=1}^{9} |P_{\text{buyer}}(d) - P_{\text{benford}}(d)|$$
4. **Normalized Score**:
   $$\text{benford\_anomaly\_score} = \text{clip}\left(1.5 \cdot \text{digit\_dev} + 1.0 \cdot \text{buyer\_mad} + 0.2 \cdot \text{is\_round}, 0.0, 1.0\right)$$

### B. Contract Splitting / Smurfing Detection (`src/features/contract_splitting.py`)

Under the Indian General Financial Rules (GFR) 2017 (Rule 149 and Rule 157):
> *"A demand for goods shall not be divided into smaller quantities to make them piece-meal purchases to avoid the necessity of obtaining the sanction of higher authority."*

Procuring officials sometimes split a ₹12 Lakh purchase into three tenders of ₹4.9 Lakhs to avoid the mandatory ₹5 Lakh committee approval or open competitive bidding.

In [`src/features/contract_splitting.py`](file:///c:/MY_DATA/EDI_SEMV/src/features/contract_splitting.py):
1. **Statutory Thresholds**:
   - `500,000` (₹5 Lakhs - GFR direct quotation ceiling)
   - `1,000,000` (₹10 Lakhs)
   - `2,500,000` (₹25 Lakhs - Limited tender vs Open tender boundary)
   - `5,000,000` (₹50 Lakhs)
   - `10,000,000` (₹1 Crore - Executive engineer vs Chief engineer delegation limit)
   - `50,000,000` (₹5 Crores)
   - `100,000,000` (₹10 Crores)
2. **Near Threshold Proximity**:
   A tender is flagged if:
   $$0.90 \times \text{Threshold} \le \text{Value} \le 0.999 \times \text{Threshold}$$
3. **Rolling Cluster Window**:
   Within a rolling window of $\pm 14$ days (`window_days`), we calculate:
   - `buyer_same_cat_recent_count`: Number of other tenders issued by the same department in the exact same category.
   - `buyer_same_cat_recent_sum`: Cumulative expenditure across those clustered tenders.
4. **Splitting Risk Formula**:
   $$\text{has\_burst} = \text{clip}\left(\frac{\text{buyer\_same\_cat\_recent\_count}}{3.0}, 0.0, 1.0\right)$$
   $$\text{splitting\_risk\_score} = \text{clip}\left(0.5 \cdot \text{is\_threshold} + 0.3 \cdot \text{has\_burst} + 0.2 \cdot (\text{is\_threshold} \times \text{has\_burst}), 0.0, 1.0\right)$$

---

## 4. The Unsupervised Machine Learning Model

### Model Architecture (`src/ml/train_models.py`)

- **Algorithm**: `sklearn.ensemble.IsolationForest`
- **Scaler**: `sklearn.preprocessing.RobustScaler` (median-centered and interquartile-range scaled, making it resistant to extreme outliers).
- **Hyperparameters** (configured in `config/pipeline.yaml`):
  ```yaml
  model:
    isolation_forest:
      contamination: 0.05    # Assumes top 5% of tenders exhibit high anomaly density
      n_estimators: 200      # 200 isolation trees
      max_samples: "auto"    # min(256, n_samples)
      random_state: 42       # Deterministic seed for reproducible scoring
  ```

### How Isolation Forest Works

Isolation Forest isolates observations by randomly selecting a feature and then randomly selecting a split value between the maximum and minimum values of that feature.
- **Anomalies** have unusual feature combinations and require **fewer random partitions** to isolate near the root of the tree (short average path length $h(x)$).
- **Normal tenders** cluster densely and require **many partitions** to isolate (long average path length).

The raw decision function returns values where lower numbers mean higher anomaly. In [`src/ml/train_models.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/train_models.py), we invert and calibrate this score into an anomaly score between `0.0` (completely normal) and `1.0` (severe statistical outlier).

---

## 5. Composite Risk Scoring (`src/ml/risk_scorer.py`)

The composite risk score ranges from **0.0 to 100.0**. It is calculated from 4 distinct sub-pillars:

$$\text{Overall Risk} = w_{\text{model}} S_{\text{ML}} + w_{\text{competition}} S_{\text{competition}} + w_{\text{timing}} S_{\text{timing}} + w_{\text{forensic}} S_{\text{forensic}}$$

### Weights & Point Breakdown

| Pillar | Weight | Sub-Components & Point Allocations | Maximum |
|--------|--------|-----------------------------------|---------|
| **1. ML Model** | **35%** (`0.35`) | `ml_anomaly_score * 100.0` | 100.0 |
| **2. Competition** | **25%** (`0.25`) | - `is_single_bidder`: **35 pts**<br>- `is_zero_bidder`: **45 pts**<br>- `high_value_single_bidder`: **25 pts**<br>- `method_risk_weight`: **up to 20 pts** | 100.0 (clipped) |
| **3. Timing & Process** | **20%** (`0.20`) | - `is_extremely_short_submission` (<3 days): **50 pts**<br>- `is_rushed_submission` (<7 days): **30 pts**<br>- `date_inversion_flag`: **30 pts**<br>- `is_published_weekend`: **20 pts**<br>- `is_abnormally_long_window` (>180 days): **15 pts** | 100.0 (clipped) |
| **4. Forensic & Splitting**| **20%** (`0.20`) | - `benford_anomaly_score * 40.0`<br>- `splitting_risk_score * 45.0`<br>- `buyer_value_zscore > 2.0`: **20 pts**<br>- `category_value_zscore > 2.5`: **15 pts** | 100.0 (clipped) |

### Risk Bands

| Band | Score Range | Meaning & Expected Action |
|------|-------------|---------------------------|
| **Critical** | $\ge 75.0$ | Multiple severe compounding red flags (e.g. single-bidder, inverted dates, split threshold). Mandatory immediate audit review. |
| **High** | $55.0 - 74.9$ | Significant procedural or statistical irregularities. Prioritized for inquiry. |
| **Medium** | $30.0 - 54.9$ | Minor deviations (e.g., weekend publication, slightly elevated buyer value). Monitored. |
| **Low** | $< 30.0$ | Fully compliant with normal competitive patterns. Routine oversight. |

---

## 6. Explainable AI (XAI) & Auditor Rationales

### SHAP Feature Attribution (`src/ml/explainability.py`)

We use `shap.TreeExplainer` on the trained Isolation Forest to compute SHAP (SHapley Additive exPlanations) values for every tender:
- For each tender, the explainer ranks the **top 3 features** driving the anomaly score.
- If a SHAP value pushes the decision score toward anomaly, its direction is labeled `increases_anomaly_risk`.
- The top drivers are serialized to JSON in `tenders.shap_drivers` for the frontend waterfall chart.

### Plain-Language Rationale Generation

In [`src/ml/explainability.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/explainability.py), `generate_auditor_explanation()` synthesizes SHAP drivers and statutory rule violations into concise, legally defensible sentences:

> *"Primary model risk indicators: Bidding Window Duration, Contract Estimated Value; Single-bidder participation pattern on a high-value contract (₹12,500,000); Compressed submission window of 2.1 days (standard is 14–30 days); Potential contract splitting indicator: value (₹4,950,000) is near statutory approval threshold with 4 similar tenders in rolling window."*

**Strict Rule**: Explanations strictly use terms like *"risk indicator"*, *"unusual pattern"*, or *"participation pattern"*. They **never** state *"fraud detected"* or *"corrupt tender"*.

---

## 7. Retraining Feedback Loop: Safe Dormancy

The retraining system lives in [`src/ml/retrain.py`](file:///c:/MY_DATA/EDI_SEMV/src/ml/retrain.py).

### Why Retraining is Dormant

When deployed, an unsupervised model should not immediately retrain on a handful of user clicks. If an auditor marks 3 false positives, training an ad-hoc supervised model would cause catastrophic overfitting on those 3 tenders.

Therefore, `retrain.py` enforces a **strict safety threshold**:
- **Minimum required verified labels**: **200** (`MIN_LABELED_CASES_REQUIRED = 200`)
- **Allowed label types**: Only binary ground-truth dispositions (`Confirmed Issue` or `False Positive`). Tentative reviews (`Needs Info`) are excluded.

### Real Execution Test

When executed against the current database (which has 10 sample test labels):

```bash
$ python -m src.ml.retrain
2026-10-22 14:52:50 [INFO] ml_retrain: Initializing Phase 10 Feedback Loop & Retraining Service...
2026-10-22 14:52:50 [WARNING] ml_retrain: [RETRAINING REFUSED] Retraining refused: Insufficient verified labels. Found 10 labeled cases, but a minimum of 200 ground-truth auditor dispositions ('Confirmed Issue' / 'False Positive') is required to activate the supervised retraining feedback loop and prevent overfitting.

--- RETRAINING JOB EXECUTION SUMMARY ---
  status: refused_insufficient_labels
  labeled_count: 10
  min_required: 200
  promoted: False
  message: Retraining refused: Insufficient verified labels. Found 10 labeled cases, but a minimum of 200 ground-truth auditor dispositions ('Confirmed Issue' / 'False Positive') is required to activate the supervised retraining feedback loop and prevent overfitting.
```

### Promotion Gate When $\ge 200$ Labels Exist

Once 200 verified labels are accumulated:
1. `retrain.py` loads the historical features and joins them with verified auditor dispositions.
2. It trains a candidate supervised model (`HistGradientBoostingClassifier`).
3. It evaluates candidate vs baseline on a 20% holdout test split (`roc_auc_score` and `average_precision_score`).
4. **Promotion Rule**: The candidate model is saved to `models/model_v{version}.joblib` and promoted **ONLY** if its holdout PR-AUC exceeds the baseline by at least `0.02` (+2%). Otherwise, the promotion is rejected and logged.

---

## 8. Honest Limitations of the Model

1. **Unsupervised Nature**: The core anomaly score identifies *statistical outliers*, not confirmed illegality. A specialized cryogenic radar contract will naturally be an outlier in price and bidder count without being corrupt.
2. **Missing Granular Item Pricing**: The model evaluates tender-level metadata (total value, dates, bidder counts). It does not have line-item unit rates (e.g. price per metric ton of cement) to detect specific product overbilling.
3. **No Direct Collusion Ring Detection in Scoring**: While the Phase 9 Network Service detects shared vendor phone numbers and bank accounts, those graph features are not yet fed directly into the Isolation Forest feature vector.
4. **Zero-Value Tenders**: When procuring entities enter ₹0 estimates (common in rate-contract or revenue-share tenders), value Z-scores and Benford features cannot provide meaningful signals and fall back to medians.

---

## 9. Machine Learning Glossary

- **Anomaly Score**: A normalized float from `0.0` (normal) to `1.0` (extreme anomaly) reflecting how isolated a tender is in high-dimensional feature space.
- **Benford's Law**: The empirical statistical principle that in naturally generated numerical data, smaller digits (1, 2) occur as the first digit much more frequently than larger digits (8, 9).
- **Contamination**: The expected proportion of outliers in the dataset, passed to Isolation Forest (`0.05` = 5%).
- **Isolation Forest**: An unsupervised tree-based ensemble algorithm that isolates anomalies instead of profiling normal data points.
- **MAD (Mean Absolute Deviation)**: The average distance between observed first-digit frequencies and theoretical Benford percentages.
- **RobustScaler**: Normalization technique that subtracts the median and divides by the interquartile range (IQR), preventing extreme procurement values from distorting scale.
- **SHAP (SHapley Additive exPlanations)**: Game-theoretic technique that attributes the contribution of each individual feature to a tender's final anomaly score.
- **TreeExplainer**: A fast, exact algorithm for computing SHAP values on tree ensemble models.
- **Z-Score**: The number of standard deviations a given value deviates from the mean/median of its group.
