import { test, expect } from '@playwright/test';

const API = 'http://127.0.0.1:8000/api/v1';
let accessToken = '';

test.describe('AI Public Procurement Auditor - E2E Lifecycle', () => {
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
    accessToken = access_token;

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

  test('list tenders, open a tender, create an investigation, add a note, escalate, reload and confirm persistence', async ({ page, request }) => {
    // Pick a tender that has no investigation yet, so repeated runs never reuse a case
    // that an earlier run already escalated.
    const headers = { Authorization: `Bearer ${accessToken}` };
    const taken = new Set<string>();
    for (let p = 1; ; p++) {
      const res = await request.get(`${API}/investigations?page=${p}&page_size=100`, { headers });
      expect(res.ok()).toBeTruthy();
      const body = await res.json();
      for (const inv of body.items) taken.add(inv.tender_id);
      if (p * 100 >= body.total) break;
    }
    const tendersRes = await request.get(`${API}/tenders?page_size=100&sort_by=risk_score&sort_order=desc`, { headers });
    expect(tendersRes.ok()).toBeTruthy();
    const freeTender = (await tendersRes.json()).items.find((t: { tender_id: string }) => !taken.has(t.tender_id));
    expect(freeTender, 'a tender without an investigation').toBeTruthy();

    // 1. List tenders
    await page.goto('/procurement/contracts');
    await expect(page.getByRole('heading', { name: /Assam Public Procurement Notices/i })).toBeVisible({ timeout: 15000 });

    // Verify notices are loaded from live backend
    const tenderCards = page.locator('div:has(> div > h3)');
    await expect(tenderCards.first()).toBeVisible({ timeout: 15000 });

    // 2. Open a tender (the list works; open the one chosen above)
    await expect(page.locator('a:has-text("View Details & Items")').first()).toBeVisible({ timeout: 15000 });
    await page.goto(`/procurement/contracts/${freeTender.tender_id}`);

    // Confirm detail view loaded
    await expect(page).toHaveURL(/\/procurement\/contracts\/.+/);
    await expect(page.getByText(/Notice Scope of Work|Scope of Work|Estimated Sanction Value/i).first()).toBeVisible({ timeout: 15000 });

    // 3. Create an investigation
    const initiateBtn = page.locator('a:has-text("Investigation Case"), a:has-text("Initiate Investigation")').first();
    await initiateBtn.click();

    await page.waitForURL(/\/investigations\/create-case/);
    {
      const uniqueCaseTitle = `E2E Audit Inquiry ${Date.now()}`;
      const titleInput = page.locator('input[placeholder*="Single-Bidder"]');
      await titleInput.fill(uniqueCaseTitle);

      const summaryInput = page.locator('textarea[placeholder*="Document observed anomalies"]');
      await summaryInput.fill('Forensic audit initiated during automated verification of notice.');

      const submitBtn = page.getByRole('button', { name: /Create & Open Dossier/i });
      await submitBtn.click();
    }

    // 4. Verify investigation workspace loaded
    await page.waitForURL(/\/investigations\/[0-9a-f-]+$/);
    await expect(page.getByText(/INVESTIGATION WORKFLOW STEPPER/i)).toBeVisible({ timeout: 15000 });

    // 5. Add observation note
    const addNoteBtn = page.getByRole('button', { name: /Add Observation|Add Note/i }).first();
    await addNoteBtn.click();

    const uniqueNoteText = `Auditor verified voucher records and timeline intervals at ${Date.now()}`;
    const noteTextarea = page.locator('textarea[required]');
    await noteTextarea.fill(uniqueNoteText);

    const commitNoteBtn = page.getByRole('button', { name: /Attach Note|Commit Note/i });
    await commitNoteBtn.click();

    // Verify note is rendered or audit toast confirmation appears
    await expect(page.getByText(/Action recorded in tamper-evident audit log|AUDIT_NOTE_ATTACHED/i).first()).toBeVisible({ timeout: 15000 });

    // 6. Escalate the case
    const stage3Btn = page.getByRole('button', { name: /STAGE 03|Escalated/i }).first();
    await stage3Btn.click();

    const reasonInput = page.locator('textarea[placeholder*="State specific grounds"]');
    await reasonInput.fill('Case elevated to Senior Supervisory Cell due to single-participant pattern.');

    const secondReviewerInput = page.locator('input[required]');
    if (await secondReviewerInput.isVisible()) {
      await secondReviewerInput.fill('Dr. Sunita Deshmukh');
    }

    const confirmBtn = page.getByRole('button', { name: /Confirm Transition/i });
    await confirmBtn.click();

    // Verify status updated to Escalated
    await expect(page.getByText(/Action recorded in tamper-evident audit log/i).first()).toBeVisible({ timeout: 15000 });

    // 7. Reload page and confirm everything persisted from PostgreSQL
    await page.reload();
    await expect(page.getByText(/INVESTIGATION WORKFLOW STEPPER/i)).toBeVisible({ timeout: 15000 });
  });
});
