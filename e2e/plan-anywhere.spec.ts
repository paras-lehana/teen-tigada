/**
 * One plan on two devices, in real browsers against the real server: a finished plan gets an ID, a
 * second device opens it by that ID, a change there reaches the first one by itself, and both
 * pages pass axe in the light and the dark scheme. WhatsApp's side of the same plan is covered by
 * the server's tests; here its message is checked up to the link that opens WhatsApp.
 */
import { blockingViolationsInEachScheme, expect, runSample, test } from './helpers.js';

const ID_WORDS = /TT-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}/;

test.describe('a plan carried to another device', () => {
  test('opens by its ID elsewhere, and a change there shows up here', async ({ page, browser }) => {
    await runSample(page);
    const bar = page.getByRole('region', { name: 'Carry on anywhere' });
    await expect(bar.getByText('Saved', { exact: true })).toBeVisible();
    const id = ID_WORDS.exec(await bar.innerText())?.[0] ?? '';
    expect(id).toMatch(ID_WORDS);
    const whatsapp = bar.getByRole('link', { name: /Continue on WhatsApp/ });
    const message = new URL((await whatsapp.getAttribute('href')) ?? '').searchParams.get('text');
    expect(message?.split('\n')[0]).toBe(`Trishund, open plan ${id}`);

    const other = await browser.newContext();
    const second = await other.newPage();
    await second.goto('/');
    await second.getByLabel('Have a plan ID?').fill(id.toLowerCase().replaceAll('-', ' '));
    await second.getByRole('button', { name: 'Open plan' }).click();
    await expect(second.getByRole('heading', { name: 'Your event plan' })).toBeVisible();
    await second.getByLabel('What would you change?').fill('40 more guests');
    await second.getByRole('button', { name: 'Try this change' }).click();
    await second.getByRole('button', { name: 'Apply to my plan' }).click();

    await expect(page.getByText(/Edited: Changed on the website/).first()).toBeVisible();
    await expect(page.getByText(/^Guests: \d+ → \d+$/).first()).toBeVisible();
    // Scanned from the top: elsewhere the sticky header half-covers whatever scrolled under it.
    await second.evaluate(() => window.scrollTo(0, 0));
    expect(await blockingViolationsInEachScheme(second)).toEqual([]);
    await other.close();
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await blockingViolationsInEachScheme(page)).toEqual([]);
  });
});
