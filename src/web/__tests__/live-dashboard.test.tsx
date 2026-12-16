/**
 * The event-day dashboard as an organiser uses it: the event clock's now and next (and a pretend
 * time), a Plan B from a quick choice or typed words applied to the plan with its exact changes
 * and undone, the guest reports read with the organiser key, counted and marked done, and the
 * page without a plan. Expected words come from core's own functions over the same plan.
 */
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { liveMoment, momentLines } from '../../core/live/live-clock.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { matchDisruption, runDrill } from '../../core/tools/drills/drills.js';
import { indiaToday } from '../lib/india-time.js';
import { DAY_DRILL_CHOICES } from '../live/DayDrill.js';
import { EventDayBoard } from '../live/EventDayBoard.js';
import { rememberLive } from '../live/live-memory.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { savePlan, savedPlan } from '../planner/saved-plan.js';
import { usePlanEdits } from '../planner/use-plan-edits.js';
import { jsonResponse, renderApp, renderAt, stubFetch } from './helpers.js';
import { eventFixture } from './planner-helpers.js';

const TODAY = indiaToday();
const EVENT = eventFixture();
const PLAN = workhorseOffline(EVENT, TODAY);
const BASE: TrioResult = {
  event: EVENT,
  plan: PLAN,
  review: { verdict: 'approved', issues: [] },
  today: TODAY,
};
const LIVE = { guestId: 'AbCdEfGhIjKlMnOpQrStUv', organiserKey: 'k'.repeat(43) };
const HAPPENED = 'What happened, or what should change?';
const DAY_PLAN = 'The day’s plan, by the event clock';

/** The dashboard over the real edit layer, as the planner session wires it. */
function Board(): ReactElement {
  const edits = usePlanEdits(BASE);
  return <EventDayBoard result={edits.result ?? BASE} edits={edits} />;
}

function dayRows(): string[] {
  const list = screen.getByRole('list', { name: DAY_PLAN });
  return within(list)
    .getAllByRole('listitem')
    .map((row) => row.textContent);
}

describe('event clock', () => {
  it('starts at the event’s start before the day, and follows a pretend time', () => {
    stubFetch();
    renderAt(<Board />);
    const at = (clock: string) =>
      momentLines(
        PLAN.schedule,
        liveMoment(PLAN.schedule, EVENT.date, EVENT.date, clock),
        EVENT.date,
      );
    const field = screen.getByLabelText('Pretend the time is');
    expect(field).toHaveValue(EVENT.startTime);
    expect(screen.getByText(at(EVENT.startTime ?? '').now)).toBeVisible();
    const third = PLAN.schedule[2];
    if (third === undefined) throw new Error('the offline plan has at least three blocks');
    fireEvent.change(field, { target: { value: third.start } });
    expect(screen.getByText(at(third.start).now)).toBeVisible();
    expect(screen.getByText(at(third.start).next)).toBeVisible();
    const marked = within(screen.getByRole('list', { name: DAY_PLAN })).getAllByRole('listitem')[2];
    expect(marked).toHaveAttribute('aria-current', 'time');
  });
});

describe('something happened', () => {
  it('reads every quick choice as a drill', () => {
    expect(DAY_DRILL_CHOICES.map((choice) => matchDisruption(choice)?.disruption)).toEqual([
      'speaker_late',
      'guest_of_honour_late',
      'heavy_rain',
      'power_cut',
      'food_short',
      'drinks_short',
      'guest_surge',
      'vendor_no_show',
      'projector_down',
    ]);
  });

  it('applies a Plan B to the plan with its changes, and undoes it', async () => {
    const user = userEvent.setup();
    stubFetch();
    renderAt(<Board />);
    const guestsLine = (guests: number) =>
      new RegExp(`for ${guests.toLocaleString('en-IN')} guests`);
    expect(screen.getByText(guestsLine(EVENT.guests))).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'More guests than expected' }));
    const input = matchDisruption('More guests than expected');
    if (input === undefined) throw new Error('the choice reads as a drill');
    const drill = runDrill(EVENT, PLAN, input, TODAY);
    expect(screen.getByRole('heading', { name: drill.title })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Apply to my plan' }));
    expect(screen.getAllByText(`Applied to your plan: ${drill.title}`)[0]).toBeVisible();
    expect(screen.getByRole('heading', { name: 'What changed' })).toBeVisible();
    expect(screen.getByText(guestsLine(drill.event.guests))).toBeVisible();
    expect(dayRows()).toHaveLength(drill.plan.schedule.length);
    await user.click(screen.getByRole('button', { name: 'Undo this Plan B' }));
    expect(screen.getByText(guestsLine(EVENT.guests))).toBeVisible();
    expect(screen.getByRole('button', { name: 'Apply to my plan' })).toBeVisible();
  });

  it('reads typed words, and says so when it cannot', async () => {
    const user = userEvent.setup();
    stubFetch();
    renderAt(<Board />);
    const field = screen.getByLabelText(HAPPENED);
    await user.type(field, 'hello there');
    await user.click(screen.getByRole('button', { name: 'Get a Plan B' }));
    expect(field).toHaveAccessibleDescription(/I could not tell what happened/);
    await user.clear(field);
    await user.type(field, 'light chali gayi');
    await user.click(screen.getByRole('button', { name: 'Get a Plan B' }));
    const drill = runDrill(EVENT, PLAN, { disruption: 'power_cut' }, TODAY);
    expect(screen.getByRole('heading', { name: drill.title })).toBeVisible();
  });
});

describe('guest reports', () => {
  it('reads the reports with the organiser key, counts them and marks one done', async () => {
    const user = userEvent.setup();
    rememberLive(EVENT, LIVE);
    const reports = [
      { id: 'r2', kind: 'noise', text: 'Too loud', at: Date.UTC(2026, 11, 14, 8, 5) },
      { id: 'r1', kind: 'dustbin', text: 'Near gate 2', at: Date.UTC(2026, 11, 14, 7, 30) },
    ];
    const fetchMock = stubFetch(jsonResponse({ reports }));
    renderAt(<Board />);
    expect(await screen.findByText('2 open: 1 Dustbin full, 1 Too loud.')).toBeVisible();
    expect(screen.getByText('Near gate 2')).toBeVisible();
    expect(screen.getByText('1:00 PM')).toBeVisible();
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe(`/api/live/events/${LIVE.guestId}/reports`);
    expect(new Headers(init?.headers).get('x-organiser-key')).toBe(LIVE.organiserKey);
    await user.click(screen.getByRole('button', { name: /^Mark done: Dustbin full/ }));
    expect(screen.getByText('1 open: 1 Too loud.')).toBeVisible();
    expect(screen.queryByText('Near gate 2')).toBeNull();
  });

  it('counts plain messages in words, before the problems', async () => {
    const user = userEvent.setup();
    rememberLive(EVENT, LIVE);
    const at = Date.UTC(2026, 11, 14, 8, 5);
    const reports = [
      { id: 'r3', kind: 'message', text: 'Let’s play antakshari', at },
      { id: 'r2', kind: 'dustbin', text: 'Near gate 2', at },
      { id: 'r1', kind: 'message', text: 'Please start the DJ', at },
    ];
    stubFetch(jsonResponse({ reports }));
    renderAt(<Board />);
    expect(await screen.findByText('3 open: 2 messages, 1 Dustbin full.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Mark done: Dustbin full/ }));
    expect(screen.getByText('2 open: 2 messages.')).toBeVisible();
  });

  it('links to the guest QR when this device has none', () => {
    stubFetch();
    renderAt(<Board />);
    expect(screen.getByRole('link', { name: 'Make the guest QR' })).toHaveAttribute(
      'href',
      '/#guest-qr',
    );
  });
});

describe('dashboard page', () => {
  it('opens from the header on a sample party when there is no plan', async () => {
    const user = userEvent.setup();
    stubFetch();
    renderApp('/');
    await user.click(screen.getByRole('link', { name: 'Event day' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Event-day dashboard' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Plan my event' })).toHaveAttribute('href', '/#plan');
    expect(screen.queryByRole('button', { name: /Open my last plan/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try it with a sample party' }));
    expect(screen.getByRole('heading', { name: 'Event clock' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Live dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(savedPlan(TODAY)).toBeUndefined();
  });

  it('opens the last plan this device made', async () => {
    const user = userEvent.setup();
    savePlan(BASE);
    stubFetch();
    renderApp('/live');
    await user.click(await screen.findByRole('button', { name: /^Open my last plan/ }));
    expect(
      screen.getByText(new RegExp(`for ${EVENT.guests.toLocaleString('en-IN')} guests`)),
    ).toBeVisible();
    expect(screen.queryByText(/This is a sample event/)).toBeNull();
  });
});
