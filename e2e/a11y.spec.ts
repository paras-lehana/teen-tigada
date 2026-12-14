/**
 * Automated accessibility scans with axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA).
 *
 * Responsibility: the home page, the about page and the 404 page, plus the home page with an
 * answer showing, in the light and the dark colour scheme, at both viewports the Playwright config
 * defines (1440 x 900 desktop and 390 x 844 phone). A serious or critical violation fails the
 * test. The answer is planned once and scanned in both schemes. Boundary: scans settled pages
 * only; behaviour is covered by journey.spec.ts.
 */
import {
  ROUTES,
  blockingViolations,
  blockingViolationsInEachScheme,
  expect,
  runSample,
  test,
} from './helpers.js';

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} scheme`, () => {
    test.use({ colorScheme: scheme });

    for (const route of Object.values(ROUTES)) {
      test(`${route} has no serious or critical violations`, async ({ page }) => {
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(await blockingViolations(page)).toEqual([]);
      });
    }
  });
}

test('the home page with an answer has no serious or critical violations', async ({ page }) => {
  await runSample(page);
  expect(await blockingViolationsInEachScheme(page)).toEqual([]);
});
