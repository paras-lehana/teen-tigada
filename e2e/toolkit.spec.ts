/**
 * The toolkit under a finished plan, driven the way a visitor uses it.
 *
 * Responsibility: every one of the eight tools opens as a selected tab with its panel showing,
 * and axe finds no serious or critical violation in any tab, in the light and the dark colour
 * scheme; a question to the assistant opens the matching tab. Boundary: the tools' numbers
 * belong to core's tests and their screens to the web tests; this spec checks that they are
 * reachable and accessible in a real browser.
 */
import type { Locator, Page } from '@playwright/test';
import { AI_WAIT_MS, blockingViolationsInEachScheme, expect, runSample, test } from './helpers.js';

/** The tab names, in the toolkit's order. */
const TOOLS = [
  'What if',
  'Plan B drill',
  'Budget risk',
  'Reality check',
  'Event kit',
  'Tasks',
  'Solo vs Trio',
  'Plan passport',
] as const;

function toolTab(page: Page, name: string): Locator {
  return page
    .getByRole('tablist', { name: 'Toolkit tools' })
    .getByRole('tab', { name, exact: true });
}

/** Opens one tool and waits for its panel. */
async function openTool(page: Page, name: string): Promise<void> {
  const tab = toolTab(page, name);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name, exact: true })).toBeVisible();
}

test.describe('the toolkit', () => {
  test('opens every tool under a finished plan, none with serious or critical violations', async ({
    page,
  }) => {
    await runSample(page);
    const found: string[] = [];
    for (const name of TOOLS) {
      await openTool(page, name);
      for (const violation of await blockingViolationsInEachScheme(page)) {
        found.push(`${name}, ${violation}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('opens the matching tool when the assistant is asked', async ({ page }) => {
    await runSample(page);
    await page.getByRole('button', { name: /open the trishund ai assistant$/i }).click();
    const input = page.getByRole('textbox', { name: /^ask trishund$/i });
    await input.fill('It’s raining — what now?');
    await input.press('Enter');
    await expect(toolTab(page, 'Plan B drill')).toHaveAttribute('aria-selected', 'true', {
      timeout: AI_WAIT_MS,
    });
  });
});
