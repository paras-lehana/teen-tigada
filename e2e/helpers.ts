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
import AxeBuilder from '@axe-core/playwright';
import {
  type ConsoleMessage,
  expect,
  test as base,
  type Locator,
  type Page,
} from '@playwright/test';

/** Routes a visitor can reach, plus a path that must render the 404 page. */
export const ROUTES = { home: '/', about: '/about', missing: '/no-such-page' } as const;

/**
 * The page contract: each value is the accessible name the planner's page gives the element, so
 * a rename in the UI is one edit here.
 */
export const UI = {
  skipLink: /skip to/i,
  sampleGroup: /try a sample/i,
  eventType: /^event type$/i,
  eventDate: /^event date$/i,
  budget: /^budget in/i,
  guests: /^number of guests$/i,
  venueIndoor: /^indoor$/i,
  submit: /^plan my event$/i,
  planHeading: /^your event plan$/i,
  notFoundHeading: /not found/i,
  homeLink: /home/i,
} as const;

/** The provenance badge: `badge--gemini` when the model answered, `badge--offline` otherwise. */
const PROVENANCE_SELECTOR = '.badge--gemini, .badge--offline';

/**
 * How long a run of the three agents may take before the plan heading shows. Each agent call can
 * take 5 to 25 s with a model (it then falls back to its offline twin), so a live run is slower
 * than a local one; raise this with the server's LLM_TIMEOUT_MS if live runs need it. Offline
 * answers arrive in milliseconds.
 */
export const AI_WAIT_MS = 90_000;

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
 * True for the one expected console error: the browser's own notice that the wrong address
 * (ROUTES.missing) answered with status 404, which the server sends on purpose.
 */
function isExpectedNotFound(message: ConsoleMessage): boolean {
  const { url } = message.location();
  if (!message.text().includes('status of 404') || !URL.canParse(url)) return false;
  return new URL(url).pathname === ROUTES.missing;
}

/**
 * Every test gets a console guard: an error logged by the page (a CSP refusal, a failed
 * request, an uncaught exception) fails the test that caused it, after its own steps ran. The
 * wrong address's own 404 status is the only exception (isExpectedNotFound).
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' && !isExpectedNotFound(message)) errors.push(message.text());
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

/** The axe rule sets every scan runs: WCAG 2.0, 2.1 and 2.2, levels A and AA. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** Impacts that fail the build; minor and moderate findings are reviewed by hand. */
const BLOCKING_IMPACTS: ReadonlySet<string> = new Set(['serious', 'critical']);

/**
 * The serious and critical axe violations on the settled page, one readable line each. `within`
 * scans one part only, for an open drop-down: whatever it happens to half-cover is not a target then.
 * @example
 * expect(await blockingViolations(page)).toEqual([]);
 */
export async function blockingViolations(page: Page, within = 'html'): Promise<string[]> {
  await settle(page);
  const results = await new AxeBuilder({ page }).include(within).withTags(WCAG_TAGS).analyze();
  return results.violations
    .filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ''))
    .map((violation) => `${violation.id}: ${violation.help} (${String(violation.nodes.length)})`);
}

/**
 * The blocking violations of the page as it stands, in the light and then the dark colour
 * scheme, each marked with its scheme. One answer is scanned twice instead of asked for twice:
 * the AI routes allow 30 requests a minute per client, and the whole suite is one client.
 * @example
 * await runSample(page);
 * expect(await blockingViolationsInEachScheme(page)).toEqual([]);
 */
export async function blockingViolationsInEachScheme(
  page: Page,
  within = 'html',
): Promise<string[]> {
  const found: string[] = [];
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const violation of await blockingViolations(page, within))
      found.push(`${colorScheme}: ${violation}`);
  }
  return found;
}

/** The form's first field: empty when the page opens. */
export function eventTypeField(page: Page): Locator {
  return page.getByLabel(UI.eventType);
}

/** The "Plan my event" button. */
export function submitButton(page: Page): Locator {
  return page.getByRole('button', { name: UI.submit });
}

/** The first "Try a sample" button. */
export function firstSample(page: Page): Locator {
  return page.getByRole('group', { name: UI.sampleGroup }).getByRole('button').first();
}

/** The heading of the finished plan, which takes focus when the plan appears. */
export function planHeading(page: Page): Locator {
  return page.getByRole('heading', { name: UI.planHeading });
}

/** The first provenance badge in the team's transcript. */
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
 * Opens the home page, fills the form from the first sample, plans it and waits for the plan
 * heading; returns the first provenance badge of the transcript.
 * @example
 * await runSample(page);
 */
export async function runSample(page: Page): Promise<Locator> {
  await page.goto(ROUTES.home);
  await firstSample(page).click();
  await submitButton(page).click();
  await expect(planHeading(page)).toBeVisible({ timeout: AI_WAIT_MS });
  return provenance(page);
}
