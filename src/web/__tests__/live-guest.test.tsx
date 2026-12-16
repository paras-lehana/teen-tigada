/**
 * The guest page as a guest uses it: opened from a guest QR's link in its own shell (no planner
 * header), now and next by India's clock, the day's plan with the block on now marked, another
 * day, a broken link, the guest chat (facts and id sent, the answer with its provenance) and
 * "Tell the organisers". Expected words come from core's own functions over the same facts.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GuestFacts, packGuestFacts } from '../../core/live/guest-facts.js';
import { liveMoment, momentLines } from '../../core/live/live-clock.js';
import { GEMINI_PROVENANCE, jsonResponse, renderApp, sentBody, stubFetch } from './helpers.js';

const GUEST_ID = 'AbCdEfGhIjKlMnOpQrStUv';
/** 07:50 UTC is 1:20 PM in India. */
const NOW = new Date('2026-12-14T07:50:00Z');
const FACTS: GuestFacts = {
  kind: 'college_fest',
  name: 'Techno Utsav',
  date: '2026-12-14',
  venue: 'outdoor',
  start: '10:00',
  schedule: [
    { start: '10:00', end: '10:30', title: 'Registration' },
    { start: '10:30', end: '12:30', title: 'Opening talks' },
    { start: '13:00', end: '14:00', title: 'Lunch' },
    { start: '14:00', end: '16:00', title: 'Prize giving' },
  ],
};

function openGuestPage(facts: GuestFacts = FACTS, query = `?e=${GUEST_ID}`): void {
  renderApp(`/guest${query}#${packGuestFacts(facts)}`);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('guest page', () => {
  it('shows the event, now and next, and the plan, in its own shell', async () => {
    const fetchMock = stubFetch();
    openGuestPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Techno Utsav' })).toBeVisible();
    const lines = momentLines(
      FACTS.schedule,
      liveMoment(FACTS.schedule, FACTS.date, FACTS.date, '13:20'),
      FACTS.date,
    );
    expect(lines).toEqual({ now: 'Lunch, until 2:00 PM.', next: 'Prize giving at 2:00 PM.' });
    expect(screen.getByText(lines.now)).toBeVisible();
    expect(screen.getByText(lines.next)).toBeVisible();
    const plan = screen.getByRole('list', { name: 'The day’s plan' });
    const rows = within(plan).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[2]).toHaveAttribute('aria-current', 'time');
    expect(rows[2]).toHaveTextContent('1:00 PM to 2:00 PM');
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('button', { name: /assistant/i })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says when the event is on another day and still shows the plan', async () => {
    stubFetch();
    openGuestPage({ ...FACTS, date: '2026-12-20' });
    expect(await screen.findByRole('heading', { name: 'When it is' })).toBeVisible();
    expect(screen.getByText('The event is on Sun, 20 Dec 2026, in 6 days.')).toBeVisible();
    expect(screen.getByText('It starts with Registration at 10:00 AM.')).toBeVisible();
    expect(
      within(screen.getByRole('list', { name: 'The day’s plan' })).getAllByRole('listitem'),
    ).toHaveLength(4);
  });

  it.each(['#not-a-link', '#', '#WzEsIm1lZXR1cCJd'])(
    'explains a broken link (%s)',
    async (hash) => {
      stubFetch();
      renderApp(`/guest?e=${GUEST_ID}${hash}`);
      expect(
        await screen.findByRole('heading', { level: 1, name: 'This event link could not be read' }),
      ).toBeVisible();
      expect(screen.getByRole('link', { name: /home page/ })).toHaveAttribute('href', '/');
    },
  );
});

describe('guest chat', () => {
  it('sends the facts and the event id, and shows the answer with its provenance', async () => {
    const user = userEvent.setup();
    const reply = { reply: 'Lunch is at 1:00 PM.', provenance: GEMINI_PROVENANCE };
    const fetchMock = stubFetch(jsonResponse(reply));
    openGuestPage();
    await user.type(await screen.findByLabelText('Your question'), 'When is lunch?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('Lunch is at 1:00 PM.')).toBeVisible();
    expect(
      screen.getByText(/Answered with Gemini · gemini-3\.5-flash-lite · 1\.2 s/),
    ).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith('/api/live/guest-chat', expect.anything());
    expect(sentBody(fetchMock)).toEqual({
      facts: FACTS,
      message: 'When is lunch?',
      history: [],
      guestId: GUEST_ID,
    });
  });

  it('says a problem was passed on, and asks for a question when the box is empty', async () => {
    const user = userEvent.setup();
    const reply = {
      reply: 'Thank you for telling us. The organisers have been told.',
      reported: 'dustbin',
      provenance: { source: 'offline', reason: 'not_set_up' },
    };
    stubFetch(jsonResponse(reply));
    openGuestPage();
    await user.click(await screen.findByRole('button', { name: 'Ask' }));
    expect(screen.getByText(/Type a question first/)).toBeVisible();
    await user.type(screen.getByLabelText(/Your question/), 'Dustbin is full');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('Sent to the organisers as “Dustbin full”.')).toBeVisible();
    expect(screen.getByText(/Offline helper/)).toBeVisible();
  });

  it('says a plain suggestion was sent, without a “Message” label', async () => {
    const user = userEvent.setup();
    const reply = {
      reply: 'Thank you. The organisers have your message.',
      reported: 'message',
      provenance: { source: 'offline', reason: 'not_set_up' },
    };
    stubFetch(jsonResponse(reply));
    openGuestPage();
    await user.type(await screen.findByLabelText(/Your question/), 'We should play antakshari');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('Sent to the organisers.')).toBeVisible();
    expect(screen.queryByText(/as “Message”/)).toBeNull();
  });
});

describe('tell the organisers', () => {
  it('sends a suggestion in the guest’s own words, with nothing to pick', async () => {
    const user = userEvent.setup();
    const text = 'Let’s play musical chairs';
    const report = { id: 'r1', kind: 'message', text, at: 1 };
    const fetchMock = stubFetch(jsonResponse({ report }, 201));
    openGuestPage();
    const send = await screen.findByRole('button', { name: 'Send to the organisers' });
    await user.click(send);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Write a message, or pick what needs fixing.',
    );
    await user.type(screen.getByLabelText(/Your message/), text);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(send);
    expect(await screen.findByText('Sent to the organisers. Thank you!')).toBeVisible();
    expect(screen.queryByText(/Message\./)).toBeNull();
    expect(sentBody(fetchMock)).toEqual({ text });
    expect(screen.getByText(/kept on our server for up to 7 days/)).toBeVisible();
  });

  it('sends a picked problem with its details, and a second press unpicks it', async () => {
    const user = userEvent.setup();
    const report = { id: 'r1', kind: 'washroom', text: 'Ladies washroom, ground floor', at: 1 };
    const fetchMock = stubFetch(jsonResponse({ report }, 201));
    openGuestPage();
    const washroom = await screen.findByRole('button', { name: 'Washroom needs cleaning' });
    await user.click(washroom);
    await user.click(washroom);
    expect(washroom).toHaveAttribute('aria-pressed', 'false');
    await user.click(washroom);
    expect(washroom).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByLabelText(/Your message/), 'Ladies washroom, ground floor');
    await user.click(screen.getByRole('button', { name: 'Send to the organisers' }));
    expect(
      await screen.findByText('Sent to the organisers: Washroom needs cleaning. Thank you!'),
    ).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/live/events/${GUEST_ID}/reports`,
      expect.anything(),
    );
    expect(sentBody(fetchMock)).toEqual({
      kind: 'washroom',
      text: 'Ladies washroom, ground floor',
    });
  });

  it('asks the guest to tell a volunteer when the link has no event id', async () => {
    stubFetch();
    openGuestPage(FACTS, '');
    expect(await screen.findByText(/This link cannot send reports/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Send to the organisers' })).toBeNull();
  });
});
