/**
 * User journeys through the shell and its example job, step by step, at both viewports.
 *
 * Responsibility: what a visitor does: the form opens empty, a sample fills it without running,
 * submitting shows an answer that says who wrote it, the keyboard alone gets there, a wrong
 * address shows the 404 page and the health check names the package version. Every test also
 * fails on a console error (helpers.ts). Against a deployed https URL (E2E_BASE_URL) the answer
 * must come from Gemini; locally the server has no gateway, so the labelled offline twin answers.
 * Boundary: behaviour only; accessibility scans are in a11y.spec.ts.
 */
import {
  AI_WAIT_MS,
  PACKAGE_VERSION,
  ROUTES,
  UI,
  expect,
  firstSample,
  inputField,
  isLive,
  provenance,
  runSample,
  submitButton,
  tabTo,
  test,
} from './helpers.js';

test('the home page opens with an empty form', async ({ page }) => {
  await page.goto(ROUTES.home);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(inputField(page)).toHaveValue('');
  await expect(provenance(page)).toHaveCount(0);
});

test('a sample fills the form without running it', async ({ page }) => {
  await page.goto(ROUTES.home);
  await firstSample(page).click();
  await expect(inputField(page)).not.toHaveValue('');
  await expect(submitButton(page)).toBeEnabled();
  await expect(provenance(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test('submitting shows an answer that says who wrote it', async ({ page, baseURL }) => {
  const badge = await runSample(page);
  await expect(badge).toContainText(isLive(baseURL) ? /gemini/i : /offline/i);
});

test('the keyboard alone reaches the answer', async ({ page }) => {
  await page.goto(ROUTES.home);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: UI.skipLink })).toBeFocused();
  await tabTo(page, firstSample(page));
  await page.keyboard.press('Enter');
  await expect(inputField(page)).not.toHaveValue('');
  await tabTo(page, submitButton(page));
  await page.keyboard.press('Enter');
  await expect(provenance(page)).toBeVisible({ timeout: AI_WAIT_MS });
});

test('a wrong address shows the 404 page with a way home', async ({ page }) => {
  await page.goto(ROUTES.missing);
  await expect(page.getByRole('heading', { level: 1, name: UI.notFoundHeading })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: UI.homeLink }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(inputField(page)).toBeVisible();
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
