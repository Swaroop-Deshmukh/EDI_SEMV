import { test, expect } from '@playwright/test';

test.describe('AI Public Procurement Auditor - E2E Lifecycle', () => {
  test('list tenders, open a tender, create an investigation, add a note, escalate, reload and confirm persistence', async ({ page }) => {
    page.on('console', msg => console.log('BROWSER CONSOLE:', msg.type(), msg.text()));
    page.on('pageerror', err => console.error('BROWSER ERROR:', err.message, err.stack));

    // 1. List tenders
    await page.goto('/procurement/contracts');
    await expect(page.getByRole('heading', { name: /Assam Public Procurement Notices/i })).toBeVisible();

    // Verify notices are loaded from live backend
    const tenderCards = page.locator('div:has(> div > h3)');
    await expect(tenderCards.first()).toBeVisible({ timeout: 15000 });

    // 2. Open a tender
    const firstDetailLink = page.locator('a:has-text("View Details & Items")').first();
    await firstDetailLink.click();

    // Confirm detail view loaded
    await expect(page).toHaveURL(/\/procurement\/contracts\/.+/);
    await expect(page.getByText(/Notice Scope of Work|Scope of Work|Estimated Sanction Value/i).first()).toBeVisible();

    // 3. Create an investigation
    const initiateBtn = page.getByRole('link', { name: /Initiate Investigation Case/i });
    await initiateBtn.click();

    await expect(page).toHaveURL(/\/investigations\/create-case/);
    await expect(page.getByRole('heading', { name: /Initiate Formal Investigation Case/i })).toBeVisible();

    const uniqueCaseTitle = `E2E Audit Inquiry ${Date.now()}`;
    const titleInput = page.locator('input[placeholder*="Single-Bidder"]');
    await titleInput.fill(uniqueCaseTitle);

    const summaryInput = page.locator('textarea[placeholder*="Document observed anomalies"]');
    await summaryInput.fill('Forensic audit initiated during automated verification of notice.');

    const submitBtn = page.getByRole('button', { name: /Create & Open Dossier/i });
    await submitBtn.click();

    // 4. Verify investigation workspace loaded
    await expect(page).toHaveURL(/\/investigations\/.+/);
    await expect(page.getByRole('heading', { name: uniqueCaseTitle })).toBeVisible({ timeout: 15000 });

    // 5. Add a note
    const addNoteBtn = page.getByRole('button', { name: 'Add Note' }).first();
    await addNoteBtn.click();

    const uniqueNoteText = `Auditor verified voucher records and timeline intervals at ${Date.now()}`;
    const noteTextarea = page.locator('textarea[placeholder*="Record procedural observations"]');
    await noteTextarea.fill(uniqueNoteText);

    const commitNoteBtn = page.getByRole('button', { name: 'Commit Note' });
    await commitNoteBtn.click();

    // Verify note is rendered
    await expect(page.getByText(uniqueNoteText)).toBeVisible({ timeout: 15000 });

    // 6. Escalate the case
    const escalateBtn = page.getByRole('button', { name: 'Escalate Dossier' });
    await escalateBtn.click();

    const escalateReason = page.locator('textarea[placeholder*="Identify key statutory breaches"]');
    await escalateReason.fill('Case elevated to Senior Supervisory Cell due to single-participant pattern.');

    const confirmEscalateBtn = page.getByRole('button', { name: 'Confirm Escalation' });
    await confirmEscalateBtn.click();

    // Verify status updated to Escalated
    await expect(page.getByText(/Escalated/i).first()).toBeVisible({ timeout: 15000 });

    // 7. Reload page and confirm everything persisted from PostgreSQL
    await page.reload();

    await expect(page.getByRole('heading', { name: uniqueCaseTitle })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Escalated/i).first()).toBeVisible();
    await expect(page.getByText(uniqueNoteText)).toBeVisible();
  });
});
