/**
 * The demo tour in a real browser.
 *
 * Responsibility: the header button starts the tour with focus on the step's heading and a lit
 * spotlight; the third step fills the college fest sample; axe finds no serious or critical
 * violation with the tour open, in both colour schemes; Escape ends it and focus goes back to the
 * button; /?tour starts it from a shared link. Boundary: stops before the run step, so the suite
 * plans no extra event (the run, the waiting step and the tabs are covered by the web tests).
 */
import type { Page } from '@playwright/test';
import { ROUTES, UI, blockingViolationsInEachScheme, expect, test } from './helpers.js';

const TOUR = /^demo tour$/i;
const FIRST = 'Teen Tigada in two minutes';

function tourCard(page: Page, title: string) {
  return page.getByRole('dialog', { name: title });
}

test.describe('the demo tour', () => {
  test('starts from the header, lights the part and fills the sample', async ({ page }) => {
    await page.goto(ROUTES.home);
    const button = page.getByRole('button', { name: TOUR });
    await button.click();
    await expect(tourCard(page, FIRST)).toBeVisible();
    await expect(page.getByRole('heading', { name: FIRST })).toBeFocused();
    await expect(page.locator('.tour-veil__ring')).toHaveCount(1);

    for (let step = 0; step < 2; step += 1) {
      await page.getByRole('button', { name: /^next$/i }).click();
    }
    await expect(tourCard(page, 'Your event in four answers')).toBeVisible();
    await expect(page.getByLabel(UI.guests)).toHaveValue('300');

    await page.keyboard.press('Escape');
    await expect(page.locator('.tour-card')).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test('has no serious or critical violations while it is open', async ({ page }) => {
    await page.goto(`${ROUTES.home}?tour`);
    await expect(tourCard(page, FIRST)).toBeVisible();
    expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  });
});
