/**
 * User journeys through the planner and the shell, step by step, at both viewports.
 *
 * Responsibility: what a visitor does: the form opens empty, a sample fills it without running
 * anything, a bad form shows its problems with focus on the first, planning shows the three
 * agents' turns (each saying who wrote it) and a focused plan, the keyboard alone gets there, the
 * plan's actions work, a wrong address shows the 404 page and the health check names the package
 * version. Every test also fails on a console error (helpers.ts). Against a deployed https URL
 * (E2E_BASE_URL) the answers come from Gemini; locally the server has no gateway, so each agent
 * answers with its labelled offline twin, which approves within the fix rounds.
 * Boundary: behaviour only; accessibility scans are in a11y.spec.ts.
 */
import {
  AI_WAIT_MS,
  PACKAGE_VERSION,
  ROUTES,
  UI,
  expect,
  eventTypeField,
  firstSample,
  isLive,
  planHeading,
  provenance,
  blockingViolationsInEachScheme,
  runSample,
  submitButton,
  tabTo,
  test,
} from './helpers.js';

test('the home page opens with an empty form and the one job as its heading', async ({ page }) => {
  await page.goto(ROUTES.home);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/three AI agents/i);
  await expect(eventTypeField(page)).toHaveValue('');
  await expect(page.getByLabel(UI.eventDate)).toHaveValue('');
  await expect(page.getByLabel(UI.budget)).toHaveValue('');
  await expect(page.getByLabel(UI.guests)).toHaveValue('');
  await expect(page.getByRole('radio', { name: UI.venueIndoor })).toBeChecked();
  await expect(provenance(page)).toHaveCount(0);
  await expect(planHeading(page)).toHaveCount(0);
});

test('a sample fills the form without running it', async ({ page }) => {
  const planRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/trio/')) planRequests.push(request.url());
  });
  await page.goto(ROUTES.home);
  await firstSample(page).click();
  await expect(eventTypeField(page)).not.toHaveValue('');
  await expect(page.getByLabel(UI.budget)).not.toHaveValue('');
  await expect(submitButton(page)).toBeEnabled();
  await expect(provenance(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  expect(planRequests).toEqual([]);
});

test('an empty form shows its problems and focuses the first one', async ({ page }) => {
  await page.goto(ROUTES.home);
  await submitButton(page).click();
  await expect(page.getByText('Choose the kind of event.')).toBeVisible();
  await expect(page.getByText('Pick the event date.')).toBeVisible();
  await expect(eventTypeField(page)).toBeFocused();
  await expect(planHeading(page)).toHaveCount(0);
});

test('planning shows the team, who wrote each turn, and a plan that takes focus', async ({
  page,
  baseURL,
}) => {
  const badge = await runSample(page);
  await expect(badge).toContainText(isLive(baseURL) ? /gemini/i : /offline/i);
  await expect(planHeading(page)).toBeFocused();
  for (const section of ['Schedule', 'Budget split', 'Checklist', 'Checked']) {
    await expect(page.getByRole('heading', { level: 3, name: section })).toBeVisible();
  }
  await expect(page.getByText(/Mastermind split the work into \d+ steps?/)).toBeVisible();
  if (!isLive(baseURL)) {
    await expect(page.getByText(/Devil's Advocate approved the plan/)).toBeVisible();
  }
});

test('the plan does not scroll sideways, its actions work and its amounts can be edited', async ({
  page,
}) => {
  await runSample(page);
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(fits, 'no horizontal scroll').toBe(true);

  await expect(page.getByRole('link', { name: /add to google calendar/i })).toHaveAttribute(
    'href',
    /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/,
  );
  await expect(page.getByRole('link', { name: /share on whatsapp/i })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/\?text=/,
  );
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download plan' }).click();
  expect((await download).suggestedFilename()).toMatch(/^teen-tigada-plan-\d{4}-\d{2}-\d{2}\.txt$/);

  // Hand edits: a lock toggles, an amount is shared by the other lines, and Undo puts it back.
  const lock = page.getByRole('button', { name: 'Lock Venue' });
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await lock.click();
  await page.getByRole('button', { name: 'Change amounts' }).click();
  expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  const venue = page.getByLabel('Venue amount in rupees');
  await venue.fill('4000');
  await venue.press('Enter');
  const edited = page.getByRole('status').filter({ hasText: 'Edited: Venue set to ₹4,000.' });
  await expect(edited).toBeVisible();
  await edited.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Edited: Venue set to ₹4,000.')).toHaveCount(0);
});

test('the keyboard alone reaches the plan', async ({ page }) => {
  await page.goto(ROUTES.home);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: UI.skipLink })).toBeFocused();
  await tabTo(page, firstSample(page));
  await page.keyboard.press('Enter');
  await expect(eventTypeField(page)).not.toHaveValue('');
  await tabTo(page, submitButton(page));
  await page.keyboard.press('Enter');
  await expect(planHeading(page)).toBeFocused({ timeout: AI_WAIT_MS });
});

test('a wrong address shows the 404 page with a way home', async ({ page }) => {
  const response = await page.goto(ROUTES.missing);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: UI.notFoundHeading })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: UI.homeLink }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(eventTypeField(page)).toBeVisible();
});

test('/api/health reports the package version and the AI set-up', async ({ request, baseURL }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  const health: unknown = await response.json();
  // A deployed URL must have the model configured; a local run may have it either way.
  const ai = isLive(baseURL)
    ? { configured: true, models: expect.any(Array) }
    : { models: expect.any(Array) };
  expect(health).toMatchObject({ status: 'ok', version: PACKAGE_VERSION, ai });
});
