/**
 * The guest QR in the Event kit tab: one press makes a live event, remembers it on this device
 * for this plan and draws the QR of a guest link that carries only guest-safe facts; a second
 * visit finds it again without a call; a failed call says why; Print puts the sheet alone on
 * paper; the dashboard is one link away.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { guestFactsFrom, unpackGuestFacts } from '../../core/live/guest-facts.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { indiaToday } from '../lib/india-time.js';
import { guestIdIn, guestLink } from '../live/guest-link.js';
import { rememberedLive } from '../live/live-memory.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { EventKitTab } from '../toolkit/b/EventKitTab.js';
import { jsonResponse, renderAt, stubFetch } from './helpers.js';
import { eventFixture } from './planner-helpers.js';

const TODAY = indiaToday();
const EVENT = eventFixture({ notes: 'Sponsor Mr Rao pays the DJ' });
const PLAN = workhorseOffline(EVENT, TODAY);
const RESULT: TrioResult = {
  event: EVENT,
  plan: PLAN,
  review: { verdict: 'approved', issues: [] },
  today: TODAY,
};
const LIVE = { guestId: 'AbCdEfGhIjKlMnOpQrStUv', organiserKey: 'k'.repeat(43) };

function renderKit() {
  return renderAt(<EventKitTab result={RESULT} turns={[]} onNotice={vi.fn()} />);
}

describe('guest QR for the venue', () => {
  it('makes a live event once, remembers it and draws the guest link’s QR', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(jsonResponse(LIVE, 201));
    const { unmount } = renderKit();
    expect(screen.getByRole('heading', { name: 'Guest QR for the venue' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Make the guest QR' }));
    expect(await screen.findByRole('img', { name: /QR code of the guest page/ })).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/live/events',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(rememberedLive(EVENT)).toEqual(LIVE);
    expect(screen.getByRole('link', { name: 'Open the event-day dashboard' })).toHaveAttribute(
      'href',
      '/live',
    );
    const link =
      screen.getByRole('link', { name: /Open the guest page/ }).getAttribute('href') ?? '';
    expect(link).toBe(guestLink(window.location.origin, LIVE.guestId, guestFactsFrom(EVENT, PLAN)));
    const url = new URL(link);
    expect(guestIdIn(url.search)).toBe(LIVE.guestId);
    const facts = unpackGuestFacts(url.hash);
    expect(facts.ok && facts.value.schedule).toHaveLength(PLAN.schedule.length);
    expect(decodeURIComponent(link)).not.toContain('Mr Rao');
    unmount();

    renderKit();
    expect(await screen.findByRole('img', { name: /QR code of the guest page/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Make the guest QR' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('puts the event name from the kit on the QR and prints the sheet alone', async () => {
    const user = userEvent.setup();
    stubFetch(jsonResponse(LIVE, 201));
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    renderKit();
    await user.type(screen.getByLabelText('Event name'), 'Techno Utsav');
    await user.click(screen.getByRole('button', { name: 'Make the guest QR' }));
    await screen.findByRole('img', { name: 'QR code of the guest page for Techno Utsav' });
    await user.click(screen.getByRole('button', { name: 'Print the guest QR' }));
    expect(print).toHaveBeenCalledOnce();
    const sheet = document.body.querySelector(':scope > .print-sheet .guest-sheet');
    expect(sheet).toHaveTextContent('Techno Utsav');
    expect(sheet).toHaveTextContent('Scan for timings and help');
    expect(sheet?.querySelector('svg.qr')).not.toBeNull();
  });

  it('says why when the live event cannot be made, and tries again', async () => {
    const user = userEvent.setup();
    const refusal = { error: { code: 'RATE_LIMITED', message: 'Please wait a moment.' } };
    stubFetch(jsonResponse(refusal, 429), jsonResponse(LIVE, 201));
    renderKit();
    await user.click(screen.getByRole('button', { name: 'Make the guest QR' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait a moment.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('img', { name: /QR code of the guest page/ })).toBeVisible();
    expect(screen.getByText(/kept on our server for up to 7 days/)).toBeVisible();
  });
});
