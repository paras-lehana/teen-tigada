/**
 * The Plan B tab with the words typed (the testers' round, 16 Dec): a drill that covers them shows
 * at once with no request; one that covers them only partly shows the closest Plan B while words
 * are written, then the server's words once this browser's own check passes them (with who wrote
 * them), or stays the closest one saying why. Expected values come from core.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { type PlanBWords, eventDetailsSchema } from '../../core/schemas/index.js';
import { readSituation, situationDrill } from '../../core/tools/drills/drills.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { DrillTab } from '../toolkit/a/DrillTab.js';
import { WRITING_NOTICE } from '../toolkit/a/use-plan-b.js';
import { jsonResponse, sentBody, stubFetch } from './helpers.js';

const TODAY = indiaToday();
const EVENT = eventDetailsSchema.parse({
  eventType: 'birthday_party',
  date: addDaysIso(TODAY, 60),
  budget: 25_000,
  guests: 40,
  venue: 'indoor',
});
const RESULT: TrioResult = {
  event: EVENT,
  plan: workhorseOffline(EVENT, TODAY),
  review: { verdict: 'approved', issues: [] },
  today: TODAY,
};
const TESTER =
  'Birthday person is stuck in traffic-arriving 45 mins late, and 25 guests are already hungry at the venue.';
const PARTLY = 'the birthday boy is 45 minutes late and the cake fell';
const GROUNDED: PlanBWords = {
  title: 'The birthday boy is late and the cake fell',
  cascade: [
    '"Cake cutting" at 7:45 PM cannot happen as planned.',
    'Guests wait for dinner while a new cake is found.',
  ],
  recovery: [
    'Serve starters now and call the birthday boy.',
    'Serve "Dinner" first at 7:45 PM, then cut the new cake at 8:45 PM.',
    'Ask a family helper to fetch a small cake from the nearest bakery.',
  ],
  messages: [
    { to: 'Volunteers', text: 'Please serve starters now and keep the guests comfortable.' },
    { to: 'Guests', text: 'Dinner is served first, at 7:45 PM; the cake follows at 8:45 PM.' },
  ],
};
const WRITTEN = { words: GROUNDED, provenance: { source: 'gemini', model: 'model-a' } };

async function describeIt(words: string) {
  const user = userEvent.setup();
  render(<DrillTab result={RESULT} turns={[]} onNotice={vi.fn()} />);
  await user.type(screen.getByRole('textbox', { name: 'Describe what went wrong' }), words);
  await user.click(screen.getByRole('button', { name: 'Run this Plan B' }));
}

describe('a Plan B for the words typed', () => {
  it('shows the birthday person’s Plan B at once, with no request', async () => {
    const fetchMock = stubFetch();
    await describeIt(TESTER);
    const drill = situationDrill(EVENT, RESULT.plan, readSituation(TESTER), TODAY);
    if (drill === undefined) throw new Error('the words name a Plan B');
    expect(screen.getByRole('heading', { level: 3, name: drill.title })).toBeInTheDocument();
    expect(drill.title).toContain('the birthday person');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows words written for them once this browser’s check passes them', async () => {
    const fetchMock = stubFetch(jsonResponse(WRITTEN));
    await describeIt(PARTLY);
    const heading = `Plan B: ${GROUNDED.title}`;
    expect(await screen.findByRole('heading', { level: 3, name: heading })).toBeInTheDocument();
    expect(screen.getByText(/^Written for your words by model-a/)).toBeInTheDocument();
    expect(screen.getByText(/Written with Gemini · model-a/)).toBeInTheDocument();
    expect(screen.queryByText(WRITING_NOTICE)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/assistant/plan-b');
    expect(sentBody(fetchMock)).toMatchObject({ message: PARTLY, event: EVENT });
  });

  it('keeps the closest Plan B, saying why, when the words make a figure up', async () => {
    const madeUp = { ...GROUNDED, cascade: ['The cake comes at 9:15 PM.', 'Costs ₹999 more.'] };
    stubFetch(jsonResponse({ ...WRITTEN, words: madeUp }));
    await describeIt(PARTLY);
    expect(
      await screen.findByText(/^Closest standard Plan B: .*failed code’s checks/),
    ).toBeVisible();
    expect(screen.queryByText(/9:15/)).not.toBeInTheDocument();
  });
});
