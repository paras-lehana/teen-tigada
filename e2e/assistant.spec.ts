/**
 * The assistant widget and the theme picker, driven the way a visitor uses them.
 *
 * Responsibility: the launcher opens the chat as a labelled dialog with focus in the input and
 * Escape puts focus back on the launcher; a question gets an answer with its provenance; one
 * sentence fills the planner's form without running it (on a phone the chat sheet then closes
 * so the form shows); a palette choice applies at once and survives a reload; axe finds no
 * serious or critical violation with the chat or the theme panel open, in both colour schemes
 * (one answer, scanned twice). Boundary: the answers' words belong to the server's tests; this
 * spec checks the widget's behaviour and accessibility.
 */
import type { Locator, Page } from '@playwright/test';
import {
  AI_WAIT_MS,
  ROUTES,
  UI,
  blockingViolationsInEachScheme,
  expect,
  planHeading,
  test,
} from './helpers.js';

const LAUNCHER = /open the trishund ai assistant$/i;
const PANEL = /trishund · online/i;
const INPUT = /^ask trishund$/i;
const FILL_SENTENCE = 'Fill the form: college fest, 300 people, ₹2 lakh, 20 Jan 2027, outdoors';

function launcher(page: Page): Locator {
  return page.getByRole('button', { name: LAUNCHER });
}

function panel(page: Page): Locator {
  return page.getByRole('dialog', { name: PANEL });
}

/** Opens the chat from the launcher and waits for focus in its input. */
async function openChat(page: Page): Promise<Locator> {
  await page.goto(ROUTES.home);
  await launcher(page).click();
  const input = panel(page).getByRole('textbox', { name: INPUT });
  await expect(input).toBeFocused();
  return input;
}

/** Sends one message and waits for the answer that follows it. */
async function ask(page: Page, input: Locator, text: string): Promise<Locator> {
  const replies = panel(page).locator('.badge--gemini, .badge--offline');
  const before = await replies.count();
  await input.fill(text);
  await input.press('Enter');
  await expect(replies).toHaveCount(before + 1, { timeout: AI_WAIT_MS });
  return replies.last();
}

test.describe('the assistant', () => {
  test('opens as a labelled dialog and Escape returns focus to the launcher', async ({ page }) => {
    await openChat(page);
    await expect(launcher(page)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(launcher(page)).toBeFocused();
  });

  test('answers a question with its provenance', async ({ page }) => {
    const input = await openChat(page);
    const badge = await ask(page, input, 'What can you do?');
    await expect(badge).toBeVisible();
    await expect(page.getByRole('log', { name: 'Conversation' })).toContainText(/plan/i);
  });

  test('fills the planner form from one sentence without running it', async ({
    page,
    isMobile,
  }) => {
    const input = await openChat(page);
    await input.fill(FILL_SENTENCE);
    await input.press('Enter');
    await expect(page.getByLabel(UI.guests)).toHaveValue('300', { timeout: AI_WAIT_MS });
    await expect(page.getByLabel(UI.eventDate)).toHaveValue('2027-01-20');
    await expect(planHeading(page)).toHaveCount(0);
    // On a phone the chat is a full-height sheet over the form, so it closes to show the form.
    await expect(page.getByRole('dialog', { name: PANEL })).toHaveCount(isMobile ? 0 : 1);
  });
});

test.describe('the theme picker', () => {
  test('applies a palette at once and remembers it after a reload', async ({ page }) => {
    await page.goto(ROUTES.home);
    const button = page.getByRole('button', { name: /^theme$/i });
    await button.click();
    await page.getByRole('radio', { name: /^midnight$/i }).check();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'midnight');
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'midnight');
  });
});

test.describe('panels open', () => {
  test('the open chat has no serious or critical violations', async ({ page }) => {
    const input = await openChat(page);
    await ask(page, input, 'What can you do?');
    expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  });

  test('the open theme panel has no serious or critical violations', async ({ page }) => {
    await page.goto(ROUTES.home);
    await page.getByRole('button', { name: /^theme$/i }).click();
    await expect(page.getByRole('dialog', { name: /^theme$/i })).toBeVisible();
    expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  });
});
