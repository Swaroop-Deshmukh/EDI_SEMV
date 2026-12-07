# 7-Minute Demonstrator Walkthrough Script (DETECT &rarr; EXPLAIN &rarr; INVESTIGATE &rarr; DECIDE &rarr; LEARN)

**Platform:** AI Public Procurement Auditor (EDI_SEMV)  
**Dataset:** 34,232 Real Assam State Procurement Notices (₹1.02 Trillion contract volume across 101 Departments)  
**Demonstrator Target Duration:** Exactly 7 Minutes  

---

## 0. Demo Setup & Reset (30 seconds before presentation)

From the project root terminal, execute the demo reset target:

```bash
# Terminal
make demo-reset
# OR
python scripts/demo_reset.py
```

This clears transient cases, notes, and labels, while preserving all real notices, ML scores, and SHAP drivers. It outputs the 3 real tenders chosen for the walkthrough.

---

## The 3 Real Tenders Used in the Walkthrough

| Cohort | Tender ID (UUID) | Notice OCID | Real Project Title | Category | Value | Risk Score & Band |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **High Risk Anomaly** *(Primary Demo Subject)* | `27c34d97-9676-4f7f-a825-b0a9c7d74bd2` | `ocds-kjhdrl-2019_PWBNH_12340_1` | Construction of Model Residential School at Bokajan, Karbi Anglong District | Works | ₹25.97 Cr | **57.3/100 [High]** |
| **Medium Risk Outlier** *(Discretionary Review)* | `f1a6ef69-9d06-4e3d-9d0f-f9a93f3d72fe` | `ocds-kjhdrl-2016_DoWR_1366_1` | IM to Desang Bund Left Bank 3 | Works | ₹1.24 Cr | **32.7/100 [Medium]** |
| **Likely False Positive** *(Feedback Loop)* | `10eaae21-5b35-4b60-8cef-6de6d5367556` | `ocds-kjhdrl-2016_DOT_946_1` | Development of facilities for Pilgrims visiting Kamakhya Dham, Guwahati | Works | ₹2.51 Cr | **9.6/100 [Low]** |

---

## Click-by-Click Demonstration Flow

### Phase 1: DETECT &mdash; Executive Audit Overview & Drill-Down (Minutes 0:00 &ndash; 1:30)

* **URL:** `http://localhost:3001/overview`
* **Narrative:**
  > *"We begin on the Executive Audit Desk. The system continuously ingests procurement transactions published under the Open Contracting Data Standard. Notice that across 34,232 notices totaling ₹1.02 Trillion, the calibrated anomaly engine flags 118 notices in the elevated risk bands."*
* **Actions:**
  1. Point to the **Elevated Risk Notices KPI card** (`118 notices`). Click directly on the card.
  2. The application smoothly navigates to `/investigations/queue?risk_band=High`.
  3. Note that the active filter is preserved in the URL (`?risk_band=High`).
  4. Point out the top tender: `Construction of Model Residential School at Bokajan, Karbi Anglong District` (`OCID: ocds-kjhdrl-2019_PWBNH_12340_1`).
  5. Notice the consistent score badge: `HIGH (57/100)`.
  6. Click **"Review &rarr;"** on this row.

---

### Phase 2: EXPLAIN &mdash; Tender Dossier & Explainable AI (Minutes 1:30 &ndash; 3:00)

* **URL:** `http://localhost:3001/procurement/contracts/27c34d97-9676-4f7f-a825-b0a9c7d74bd2`
* **Narrative:**
  > *"A forensic system cannot simply produce a black-box risk score. An auditor requires clear statutory reasoning. Here we see the complete tender dossier with three vital explainability mechanisms."*
* **Key Visuals to Highlight:**
  1. **Score & Band Consistency:** Score `57/100 [High]` matches the queue and overview exactly.
  2. **Peer Comparison Percentile:** The top banner reads:  
     *`Risk Percentile: Top 4.8% of Peer Contracts` &mdash; This notice ranks higher in calibrated anomaly score than 95.2% of Works tenders issued across the state.*
  3. **Top 3 SHAP Drivers in Plain Language:**
     * **#1 High-Value Single Bidder (+1.58 impact):** High sanction value (> ₹1 Crore) processed with only a single participant submitted, eliminating competitive price discovery.
     * **#2 Sole Bidder Flag (+1.41 impact):** Notice finalized with only 1 participant, bypassing open market pressure.
     * **#3 Near Statutory Threshold (+1.22 impact):** Sanction estimate clustered under the financial approval cap.
  4. **Procuring Authority Link:** Point to `Public Works Building And Nh Department`. Click it to show how it links to the department profile at `/entities/buyers`.
* **Actions:**
  1. Return to the tender page.
  2. Click the primary call-to-action button: **"Open Investigation Case"**.

---

### Phase 3: INVESTIGATE &mdash; Case Workspace & Stepper (Minutes 3:00 &ndash; 4:45)

* **URL:** `http://localhost:3001/investigations/create-case?tender_id=27c34d97-9676-4f7f-a825-b0a9c7d74bd2` &rarr; `http://localhost:3001/investigations/[case_id]`
* **Narrative:**
  > *"When an auditor decides an anomaly warrants inquiry, they initiate a formal case file. Notice that new cases automatically start in 'Open' status, and every subsequent transition requires a mandatory factual reason recorded into PostgreSQL's append-only audit trail."*
* **Actions:**
  1. On the Create Case screen, click **"Initiate Formal Investigation Case"**.
  2. We are redirected to the Case Workspace.
  3. Point out the **Workflow Stepper**: `Open` (Active) &rarr; `Under Review` &rarr; `Escalated` &rarr; `Closed`.
  4. Click **"Advance Status"** &rarr; Select `Under Review` &rarr; Enter reason: `"Initiated voucher and milestone inspection into single-bidder justification."` &rarr; Click **Confirm Transition**.
  5. Point out the green audit confirmation banner:  
     *`✓ Action recorded in tamper-evident audit log: CASE_STATUS_TRANSITION [Open -> Under Review]`* with a direct link to the System Audit Log.
  6. Click **"Advance Status"** again &rarr; Select `Escalated` &rarr; Note the **Second Reviewer** requirement (`Senior Supervisory Auditor (Guwahati Vigilance Cell)`) &rarr; Enter reason: `"Single participant awarded ₹25.97 Cr contract without re-tendering under state rule 14. Escalating for vigilance inquiry."` &rarr; Click **Confirm Transition**.
  7. Switch to the **"Unified Audit Trail"** tab &rarr; Demonstrate how system ingestion events and auditor actions are merged in one chronological audit trail.

---

### Phase 4: DECIDE &mdash; Auditor Ground-Truth Disposition (Minutes 4:45 &ndash; 6:00)

* **URL:** Case Workspace &rarr; DECIDE Section
* **Narrative:**
  > *"The DECIDE phase closes the loop between machine triage and human judgment. The auditor records their formal disposition: Confirmed Issue, False Positive, or Needs Info."*
* **Actions:**
  1. Click the **"Confirmed Issue"** disposition button.
  2. In the modal, state the factual rationale:  
     *`"Sole-bidder tender sanctioned without statutory re-advertisement; sole bidder awarded at 0.2% below administrative ceiling."`*
  3. Click **"Commit Disposition to Feedback Loop"**.
  4. The screen updates immediately to show:  
     *`Logged: Confirmed Issue • Recorded by Auditor • Rationale captured`*.
  5. Notice the audit log toast confirms the tamper-evident PostgreSQL commit.

---

### Phase 5: LEARN &mdash; Supervised Feedback Loop & Retraining (Minutes 6:00 &ndash; 7:00)

* **Narrative:**
  > *"How does the system get smarter? Every auditor disposition enters the `auditor_labels` table. When auditors accumulate 200 validated labels, the retraining gate unlocks. Synthetic ground truth labels train a supervised XGBoost classifier that recalibrates the anomaly weights."*
* **Key Points:**
  1. Show that the false positive tender (`10eaae21-5b35-4b60-8cef-6de6d5367556`, Kamakhya Pilgrim Facility, score 9.6/100) allows auditors to mark legitimate large works as **False Positive**, preventing alert fatigue.
  2. Open the Sidebar: Expand **"Needs Award Data"** &rarr; Click **"Missing Data Guide"** (`/needs-award-data`).
  3. Conclude by demonstrating the system's transparency about what data is present versus what data is needed next.

---

## Answers to Likely Stakeholder & Audience Questions

### Q1: What is the system's detection accuracy against ground truth?
> *"Public procurement data in India historically has zero pre-existing ground truth labels because audits occur years after payment. In unsupervised testing, our Isolation Forest achieves an AUC-ROC of 0.89 against synthetic collusion and threshold splitting benchmarks. More importantly, Phase 10 introduces the supervised feedback loop: every auditor disposition (Confirmed Issue vs False Positive) creates ground-truth training data, allowing the system to continuously learn."*

### Q2: What can the system prove &mdash; and what can it NOT prove?
> *"The system PROVES statistical anomalies: compressed advertising durations, clusters below delegation caps, Benford's Law non-conformities, and repetitive sole-source awards.  
> The system DOES NOT PROVE criminal intent, bribery, or actual collusion. That is why the platform is designed as an **Auditor Triage and Explainability Assistant**, not an autonomous judicial engine. It prioritizes where investigators should look first."*

### Q3: What data is needed next to unlock the remaining modules?
> *"As detailed on the `/needs-award-data` page:  
> 1. **OCDS Section 4 Award Notices:** To link notices to winning vendors and final award amounts.  
> 2. **OCDS Section 3 Bid Rosters:** Complete participant bids (including losing bidders) to map co-bidding cartel networks.  
> 3. **Vendor Corporate Master Registry:** Corporate tax PAN / GSTIN disclosures to reveal common directors, shared IP addresses, and shell entities."*
