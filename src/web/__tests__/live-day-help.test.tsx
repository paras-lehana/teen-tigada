/**
 * A change asked for on the event day, in the dashboard's one box: a guest's wish repeated by the
 * organiser ("extend games time to 8pm from 7:30pm") changes the programme once applied and is
 * undone in one press; problems still get a Plan B, and one that fits the words only partly asks
 * for words written for them and says why when none come; and a guest's message the plan can act
 * on is tried from the feed. Runs on the sample party the dashboard itself offers.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { indiaToday } from '../lib/india-time.js';
import { answerDay } from '../live/day-help.js';
import { EventDayBoard } from '../live/EventDayBoard.js';
import { rememberLive } from '../live/live-memory.js';
import { sampleDay } from '../planner/sample-day.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { usePlanEdits } from '../planner/use-plan-edits.js';
import { jsonResponse, renderAt, stubFetch } from './helpers.js';

const LIVE = { guestId: 'AbCdEfGhIjKlMnOpQrStUv', organiserKey: 'k'.repeat(43) };
const HAPPENED = 'What happened, or what should change?';

function sampleParty(): TrioResult {
  const party = sampleDay(indiaToday());
  if (party === undefined) throw new Error('the sample party is valid');
  return party;
}
const PARTY = sampleParty();

function PartyBoard(): ReactElement {
  const edits = usePlanEdits(PARTY);
  return <EventDayBoard result={edits.result ?? PARTY} edits={edits} />;
}

function dayRows(): string[] {
  const list = screen.getByRole('list', { name: 'The day’s plan, by the event clock' });
  return within(list)
    .getAllByRole('listitem')
    .map((row) => row.textContent);
}

describe('a change asked for on the day', () => {
  it('extends the games as a guest asked, applies it and undoes it', async () => {
    const user = userEvent.setup();
    stubFetch();
    renderAt(<PartyBoard />);
    expect(screen.getByText(/This is a sample event/)).toBeVisible();
    const before = dayRows();
    await user.type(
      screen.getByLabelText(HAPPENED),
      'guest are telling to extend games time to 8pm from 7:30pm',
    );
    await user.click(screen.getByRole('button', { name: 'Get a Plan B' }));
    const headline = '"Games and activities" now ends at 8:00 PM (was 7:15 PM).';
    expect(screen.getAllByText(headline)[0]).toBeVisible();
    expect(dayRows()).toEqual(before);
    await user.click(screen.getByRole('button', { name: 'Apply to my plan' }));
    expect(dayRows().join(' ')).toContain('6:30 PM to 8:00 PMGames and activities');
    await user.click(screen.getByRole('button', { name: 'Undo this change' }));
    expect(dayRows()).toEqual(before);
  });

  it.each([
    ['juice is running out', 'drill'],
    ['speaker is late', 'drill'],
    ['speaker is late, move dinner to 9 pm', 'change'],
    ['50 more guests', 'drill'],
    ['budget 40,000', 'change'],
    ['power cut till 8', 'drill'],
    ['hello there', 'error'],
    ['', 'error'],
    ['extend karaoke to 8pm', 'error'],
  ] as const)('answers "%s" with a %s', (words, kind) => {
    expect(answerDay(PARTY, words, new Set()).kind).toBe(kind);
  });

  it('asks for words for a Plan B that fits only partly, and says why none came', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch();
    fetchMock.mockImplementation((input) =>
      Promise.resolve(
        input === '/api/assistant/plan-b'
          ? jsonResponse({ provenance: { source: 'offline', reason: 'quota' } })
          : jsonResponse({}, 404),
      ),
    );
    renderAt(<PartyBoard />);
    await user.type(screen.getByLabelText(HAPPENED), 'the birthday boy is late and the cake fell');
    await user.click(screen.getByRole('button', { name: 'Get a Plan B' }));
    const why = /^Closest standard Plan B: .*today’s free AI allowance is used up/;
    expect(await screen.findByText(why)).toBeVisible();
    expect(
      screen.getByRole('heading', { name: /the birthday person is 30 minutes late/ }),
    ).toBeVisible();
  });

  it('tries a guest’s message from the feed, and only one the plan can act on', async () => {
    const user = userEvent.setup();
    rememberLive(PARTY.event, LIVE);
    const at = Date.UTC(2026, 11, 14, 8, 5);
    const reports = [
      { id: 'r2', kind: 'message', text: 'Please extend the games to 8 pm', at },
      { id: 'r1', kind: 'message', text: 'We should play musical chairs', at },
    ];
    stubFetch(jsonResponse({ reports }));
    renderAt(<PartyBoard />);
    await user.click(await screen.findByRole('button', { name: 'See what it changes' }));
    expect(screen.getByLabelText(HAPPENED)).toHaveValue('Please extend the games to 8 pm');
    expect(screen.getByRole('heading', { name: 'Something happened?' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Apply to my plan' })).toBeVisible();
  });
});
