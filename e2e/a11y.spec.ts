/**
 * Automated accessibility scans with axe-core (WCAG 2.0, 2.1 and 2.2, levels A and AA).
 *
 * Responsibility: the home page, the about page and the 404 page, plus the home page with an
 * answer showing, in the light and the dark colour scheme, at both viewports the Playwright config
 * defines (1440 x 900 desktop and 390 x 844 phone). A serious or critical violation fails the
 * test. Boundary: scans settled pages only; behaviour is covered by journey.spec.ts.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { ROUTES, expect, runSample, settle, test } from './helpers.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** Impacts that fail the build; minor and moderate findings are reviewed by hand. */
const BLOCKING_IMPACTS: ReadonlySet<string> = new Set(['serious', 'critical']);

/** The blocking violations on the settled page, one readable line each. */
async function blockingViolations(page: Page): Promise<string[]> {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations
    .filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ''))
    .map((violation) => `${violation.id}: ${violation.help} (${String(violation.nodes.length)})`);
}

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

    test('the home page with an answer has no serious or critical violations', async ({ page }) => {
      await runSample(page);
      expect(await blockingViolations(page)).toEqual([]);
    });
  });
}
