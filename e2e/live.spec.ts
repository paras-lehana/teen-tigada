/**
 * Event day in a real browser: a guest opens the venue's guest link and sees the event, what is
 * on now and next by India's clock, and the day's plan, in the page's own shell (no planner
 * header), with no serious or critical axe violation in the light or the dark scheme; a broken
 * link explains itself. Boundary: the link is built here from fixed facts and the browser's clock
 * is fixed, so no plan is run and no AI is called.
 */
import { blockingViolationsInEachScheme, expect, test } from './helpers.js';

/** 07:50 UTC is 1:20 PM in India, during the lunch block below. */
const FIXED_TIME = new Date('2026-12-14T07:50:00Z');
/** A live event's id: 16 random bytes in base64url (it is never called in this spec). */
const GUEST_ID = 'AbCdEfGhIjKlMnOpQrStUv';
/** The day's blocks: [start, end, title]. */
const SCHEDULE = [
  ['10:00', '10:30', 'Registration'],
  ['10:30', '12:30', 'Opening talks'],
  ['13:00', '14:00', 'Lunch'],
  ['14:00', '16:00', 'Prize giving'],
];
/** The guest QR's packing: [format, kind, date, venue, start, schedule, name]. */
const FACTS = [1, 'college_fest', '2026-12-14', 'outdoor', '10:00', SCHEDULE, 'Techno Utsav'];
const GUEST_LINK = `/guest?e=${GUEST_ID}#${Buffer.from(JSON.stringify(FACTS)).toString('base64url')}`;

test.describe('event day: the guest page', () => {
  test('shows now, next and the day’s plan from a guest link, accessible in both schemes', async ({
    page,
  }) => {
    await page.clock.setFixedTime(FIXED_TIME);
    const response = await page.goto(GUEST_LINK);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Techno Utsav' })).toBeVisible();
    await expect(page.getByText('Lunch, until 2:00 PM.')).toBeVisible();
    await expect(page.getByText('Prize giving at 2:00 PM.')).toBeVisible();
    const plan = page.getByRole('list', { name: 'The day’s plan' });
    await expect(plan.getByRole('listitem')).toHaveCount(SCHEDULE.length);
    await expect(plan.locator('[aria-current="time"]')).toContainText('Lunch');
    await expect(page.getByRole('banner')).toHaveCount(0);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Send to the organisers' })).toBeVisible();
    expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  });

  test('explains a broken guest link', async ({ page }) => {
    await page.goto('/guest#not-a-guest-link');
    await expect(
      page.getByRole('heading', { level: 1, name: 'This event link could not be read' }),
    ).toBeVisible();
    expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  });
});
