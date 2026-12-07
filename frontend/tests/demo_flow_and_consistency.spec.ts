import { test, expect } from '@playwright/test';

test.describe('Demonstrator Flow & Consistency E2E', () => {
  const highRiskTenderId = '27c34d97-9676-4f7f-a825-b0a9c7d74bd2';
  const highRiskOcid = 'ocds-kjhdrl-2019_PWBNH_12340_1';

  const consistencyTenderId = 'fe298327-2914-4235-875f-b9efce9ac69c';
  const consistencyOcid = 'ocds-kjhdrl-2019_ID_14136_1';

  test.beforeEach(async ({ request, page }) => {
    // Authenticate with backend and inject JWT into localStorage
    const loginRes = await request.post('http://127.0.0.1:8000/api/v1/auth/login', {
      data: {
        email: 'sunita.deshmukh@audit.gov.in',
        password: 'Auditor@2026',
      },
    });
    expect(loginRes.ok()).toBeTruthy();
    const { access_token, user } = await loginRes.json();

    // Same storage shape AuthContext writes after a real sign-in.
    const uiUser = {
      id: user.user_id,
      name: 'Dr. Sunita Deshmukh',
      email: user.email,
      role: 'Senior Auditor',
      employeeId: 'SAUD-1092',
      department: user.department ?? '',
      assignedCasesCount: 0,
    };
    await page.addInitScript(
      ({ token, profile }) => {
        window.localStorage.setItem('gov_auditor_token', token);
        window.localStorage.setItem('gov_auditor_user', JSON.stringify(profile));
      },
      { token: access_token, profile: uiUser },
    );
  });

  test('CONSISTENCY: same tender shows identical score and band across Overview, Queue, Tender page, and Case page', async ({ page }) => {
    // 1. Overview Page
    await page.goto('/overview');
    await expect(page.getByRole('heading', { name: /Executive Audit Dashboard/i })).toBeVisible({ timeout: 15000 });

    const overviewRow = page.getByTestId(`overview-tender-${consistencyOcid}`);
    await expect(overviewRow).toBeVisible({ timeout: 15000 });
    // Verify score 71/100 and HIGH band on overview
    await expect(overviewRow.getByText('HIGH', { exact: true })).toBeVisible();
    await expect(overviewRow.getByText(/71\/100/i)).toBeVisible();

    // 2. Queue Page
    await page.goto('/investigations/queue?search=Tubewell');
    await expect(page.getByRole('heading', { name: /Procurement Anomaly Triage Queue/i })).toBeVisible({ timeout: 15000 });
    const queueRow = page.locator(`tr:has-text("${consistencyOcid}")`).first();
    await expect(queueRow).toBeVisible({ timeout: 15000 });
    await expect(queueRow.getByText('HIGH', { exact: true })).toBeVisible();
    await expect(queueRow.getByText(/71\/100/i)).toBeVisible();

    // 3. Tender Dossier Page
    await page.goto(`/procurement/contracts/${consistencyTenderId}`);
    await expect(page.getByRole('heading', { name: /Installation of solar\/electrical powered Tubewell/i })).toBeVisible({ timeout: 15000 });
    // Verify badge on tender page matches identical score and band
    const tenderBadge = page.locator('span:has-text("HIGH")').first();
    await expect(tenderBadge).toBeVisible();
    await expect(tenderBadge.getByText(/71\/100/i)).toBeVisible();

    // 4. Case Dossier Page (Navigate to Case Workspace)
    await page.goto(`/investigations/create-case?tender_id=${consistencyTenderId}`);
    const submitBtn = page.getByRole('button', { name: /Create & Open Dossier/i });
    await expect(submitBtn).toBeVisible({ timeout: 15000 });
    await submitBtn.click();

    await page.waitForURL(/\/investigations\/[0-9a-f-]+$/);
    // Verify case workspace displays the identical score and band
    const caseBadge = page.getByTestId('case-risk-badge');
    await expect(caseBadge).toBeVisible({ timeout: 15000 });
    await expect(caseBadge.getByText('HIGH', { exact: true })).toBeVisible();
    await expect(caseBadge.getByText(/71\/100/i)).toBeVisible();
  });

  test('FULL DEMO PATH: DETECT -> EXPLAIN -> INVESTIGATE -> DECIDE -> LEARN (no dead ends)', async ({ page }) => {
    // ==========================================
    // STAGE 1: DETECT (Overview & Queue Drilldown)
    // ==========================================
    await page.goto('/overview');
    await expect(page.getByRole('heading', { name: /Executive Audit Dashboard/i })).toBeVisible({ timeout: 15000 });

    // Drill down via Elevated Risk Notices KPI card
    const elevatedCard = page.locator('a[href*="/investigations/queue?risk_band=High"]').first();
    await expect(elevatedCard).toBeVisible();
    await elevatedCard.click();

    // Verify Queue URL and filter preserved
    await expect(page).toHaveURL(/\/investigations\/queue\?risk_band=High/);
    await expect(page.getByRole('heading', { name: /Procurement Anomaly Triage Queue/i })).toBeVisible({ timeout: 15000 });

    // Filter by Bokajan demo tender
    const searchInput = page.locator('input[placeholder*="Filter by notice OCID"]');
    await searchInput.fill('Bokajan');

    // Find and click Review on the high risk demo tender
    const tenderRow = page.locator(`tr:has-text("${highRiskOcid}")`).first();
    await expect(tenderRow).toBeVisible({ timeout: 15000 });
    const reviewBtn = tenderRow.locator('a:has-text("Review")');
    await reviewBtn.click();

    // ==========================================
    // STAGE 2: EXPLAIN (Tender Detail Dossier)
    // ==========================================
    await expect(page).toHaveURL(new RegExp(`/procurement/contracts/${highRiskTenderId}`));
    await expect(page.getByRole('heading', { name: /Construction of Model Residential School/i })).toBeVisible({ timeout: 15000 });

    // Verify Peer Percentile & Plain Language SHAP
    await expect(page.getByText(/Peer Comparison Percentile/i)).toBeVisible();
    await expect(page.getByText(/Top 3 Anomaly Feature Drivers/i)).toBeVisible();
    await expect(page.getByText(/High-value sanction/i).first()).toBeVisible();

    // Verify Buyer Link
    const buyerLink = page.getByRole('link', { name: /Public Works Building And Nh Department/i }).first();
    await expect(buyerLink).toBeVisible();

    // Click Primary Action: Open Investigation Case (or View Active Case if already open)
    const openCaseBtn = page.locator('a:has-text("Investigation Case"), a:has-text("View Active Case")').first();
    await expect(openCaseBtn).toBeVisible();
    await openCaseBtn.click();

    // If navigated to create-case page, submit form to open dossier
    await page.waitForURL(/\/investigations\//);
    if (page.url().includes('/create-case')) {
      const createBtn = page.getByRole('button', { name: /Create & Open Dossier/i });
      await expect(createBtn).toBeVisible({ timeout: 15000 });
      await createBtn.click();
    }

    // ==========================================
    // STAGE 3: INVESTIGATE (Stepper & Audit Trail)
    // ==========================================
    await page.waitForURL(/\/investigations\/[0-9a-f-]+$/);
    await expect(page.getByText(/INVESTIGATION WORKFLOW STEPPER/i)).toBeVisible({ timeout: 15000 });

    // Verify Status Stepper starts at Open
    await expect(page.getByText(/STAGE 01/i)).toBeVisible();

    // Advance Status to "Under Review"
    const advanceBtn = page.getByRole('button', { name: /Advance Status/i });
    await advanceBtn.click();

    const reasonInput = page.locator('textarea[placeholder*="State specific grounds"]');
    await reasonInput.fill('Auditor initiated physical voucher review and sole-bidder verification.');
    const confirmTransitionBtn = page.getByRole('button', { name: /Confirm Transition/i });
    await confirmTransitionBtn.click();

    // Verify Audit Confirmation banner appears
    await expect(page.getByText(/Action recorded in tamper-evident audit log/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('link', { name: /View Audit Log/i })).toBeVisible();

    // ==========================================
    // STAGE 4: DECIDE (Auditor Disposition)
    // ==========================================
    // The demo case persists between runs; a disposition is recorded at most once.
    const confirmedBtn = page.getByRole('button', { name: /Confirmed Issue/i });
    const alreadyLogged = page.getByText(/^Logged: /);
    await expect(confirmedBtn.or(alreadyLogged)).toBeVisible({ timeout: 15000 });
    if (await confirmedBtn.isVisible()) {
      await confirmedBtn.click();

      const dispReason = page.locator('textarea[placeholder*="Provide factual audit rationale"]');
      await dispReason.fill('Sole bidder accepted without mandatory re-advertising under state rule 14.');

      const commitDispBtn = page.getByRole('button', { name: /Commit Disposition/i });
      await commitDispBtn.click();

      await expect(page.getByText(/Logged: Confirmed Issue/i)).toBeVisible({ timeout: 15000 });
    } else {
      await expect(alreadyLogged).toBeVisible();
    }

    // ==========================================
    // STAGE 5: LEARN & PREREQUISITES (No Dead Ends)
    // ==========================================
    // Open sidebar "Needs Award Data"
    const needsAwardBtn = page.locator('button:has-text("Needs Award Data")');
    await needsAwardBtn.click();

    const guideLink = page.getByRole('link', { name: /Missing Data Guide/i });
    await expect(guideLink).toBeVisible();
    await guideLink.click();

    await expect(page).toHaveURL(/\/needs-award-data/);
    await expect(page.getByRole('heading', { name: /Modules Requiring Post-Notice Award Disclosures/i })).toBeVisible();

    // Click back to Anomaly Queue to complete the circular connected flow
    const returnQueueBtn = page.getByRole('link', { name: /Open Anomaly Queue/i });
    await expect(returnQueueBtn).toBeVisible();
    await returnQueueBtn.click();

    await expect(page).toHaveURL(/\/investigations\/queue/);
    await expect(page.getByRole('heading', { name: /Procurement Anomaly Triage Queue/i })).toBeVisible();
  });
});
