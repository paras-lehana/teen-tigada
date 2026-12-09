/**
 * Shared end-to-end steps and the page contract every spec relies on.
 *
 * Responsibility: one place for the accessible names the journeys use (adapt them here when the
 * product's screens change), the console-error guard every test gets, the settle-before-scan step,
 * the keyboard walk and the run-the-sample flow. Boundary: no assertions about product content;
 * the specs own those. Selectors are accessible names or roles, with one exception: the
 * provenance badge is found by its documented class, because its words change with the model.
 */
import { readFileSync } from 'node:fs';
import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** Routes a visitor can reach, plus a path that must render the 404 page. */
export const ROUTES = { home: '/', about: '/about', missing: '/no-such-page' } as const;

/**
 * The page contract (delete-or-adapt with the example job at 09:45). Each value is the
 * accessible name the web shell gives the element, so a rename in the UI is one edit here.
 */
export const UI = {
  skipLink: /skip to/i,
  sampleGroup: /try a sample/i,
  input: /text to summari[sz]e/i,
  submit: /^summari[sz]e/i,
  notFoundHeading: /not found/i,
  homeLink: /home/i,
} as const;

/** The provenance badge: `badge--gemini` when the model answered, `badge--offline` otherwise. */
const PROVENANCE_SELECTOR = '.badge--gemini, .badge--offline';

/**
 * The server tries each model in turn, each up to LLM_TIMEOUT_MS, before the offline twin answers.
 * Rule: models x LLM_TIMEOUT_MS + 10 s <= this wait (2 x 25 s + 10 s = 60 s by default); raise
 * both together. Offline answers arrive in milliseconds.
 */
export const AI_WAIT_MS = 60_000;

/** Upper bound on Tab presses to reach any control; the shell has well under this many stops. */
const MAX_TAB_PRESSES = 40;

/** The version in package.json, which `/api/health` and the README must repeat. */
export const PACKAGE_VERSION = readPackageVersion();

function readPackageVersion(): string {
  const manifest: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const version =
    typeof manifest === 'object' && manifest !== null && 'version' in manifest
      ? manifest.version
      : undefined;
  if (typeof version !== 'string') throw new Error('package.json has no version string');
  return version;
}

/**
 * Every test gets a console guard: an error logged by the page (a CSP refusal, a failed
 * request, an uncaught exception) fails the test that caused it, after its own steps ran.
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await use(errors);
      expect(errors, 'console errors on the page').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * True when the run targets a deployed https URL, where Gemini answers; a local server started
 * with a blank gateway URL answers with the labelled offline twin.
 * @example
 * isLive('https://example.com'); // true
 */
export function isLive(baseURL: string | undefined): boolean {
  return (baseURL ?? '').startsWith('https://');
}

/**
 * Waits until every finite animation has finished, so a scan sees the settled page rather than a
 * half-faded frame. Looping animations never finish and are skipped.
 * @example
 * await settle(page);
 */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter(
        (animation) =>
          animation.timeline === document.timeline &&
          animation.effect?.getComputedTiming().iterations !== Infinity,
      )
      .every((animation) => animation.playState === 'finished'),
  );
}

/** The example job's text field. */
export function inputField(page: Page): Locator {
  return page.getByLabel(UI.input);
}

/** The example job's submit button. */
export function submitButton(page: Page): Locator {
  return page.getByRole('button', { name: UI.submit });
}

/** The first "Try a sample" button. */
export function firstSample(page: Page): Locator {
  return page.getByRole('group', { name: UI.sampleGroup }).getByRole('button').first();
}

/** The provenance badge of the answer on screen. */
export function provenance(page: Page): Locator {
  return page.locator(PROVENANCE_SELECTOR).first();
}

/**
 * Presses Tab until `target` holds focus, the way a keyboard user reaches it, and fails if it
 * is never reached.
 * @example
 * await tabTo(page, submitButton(page));
 */
export async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let press = 0; press < MAX_TAB_PRESSES; press += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`not reachable with ${String(MAX_TAB_PRESSES)} Tab presses`);
}

/**
 * Opens the home page, fills the form from the first sample, submits it and waits for the
 * answer's provenance badge.
 * @example
 * await runSample(page);
 */
export async function runSample(page: Page): Promise<Locator> {
  await page.goto(ROUTES.home);
  await firstSample(page).click();
  await submitButton(page).click();
  const badge = provenance(page);
  await expect(badge).toBeVisible({ timeout: AI_WAIT_MS });
  return badge;
}
