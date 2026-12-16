/**
 * The What-if tab's season checks and "Not changed" lines, on a New Year office party.
 *
 * Responsibility: the owner's sentence (LED wall and console on the open lawn, only chilled shakes
 * and ice-cream at 9 PM) changes nothing on an outdoor plan: the field says the event is already
 * outdoors and "Check this" lists the warm-food and canopy checks and what the plan cannot hold;
 * a move outdoors in January shows its checks inside the result. Every expected line comes from
 * core's report. Boundary: the tab rendered alone, on this device.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { workhorseOffline } from '../../core/planner/offline.js';
import { type EventDetailsInput, eventDetailsSchema } from '../../core/schemas/index.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { whatIfOutcome } from '../toolkit/a/what-if-model.js';
import { WhatIfTab } from '../toolkit/a/WhatIfTab.js';

const TODAY = '2026-12-09';
const SAID =
  'Place the main LED wall and audio mixing console in the open lawn with no canopy, and serve only chilled shakes and ice-cream 9:00 PM.';

function partyOn(overrides: Partial<EventDetailsInput> = {}): TrioResult {
  const event = eventDetailsSchema.parse({
    eventType: 'office_party',
    date: '2027-01-01',
    budget: 150_000,
    guests: 80,
    venue: 'outdoor',
    startTime: '19:00',
    ...overrides,
  });
  const plan = workhorseOffline(event, TODAY);
  return { event, plan, review: { verdict: 'approved', issues: [] }, today: TODAY };
}

async function tryChange(result: TrioResult, sentence: string) {
  const onNotice = vi.fn();
  render(<WhatIfTab result={result} turns={[]} onNotice={onNotice} />);
  const user = userEvent.setup();
  const field = screen.getByRole('textbox', { name: 'What would you change?' });
  await user.type(field, `${sentence}{Enter}`);
  return { field, onNotice };
}

function notesUnder(level: number): string[] {
  const heading = screen.getByRole('heading', { level, name: 'Check this' });
  const list = heading.parentElement?.querySelector('ul');
  if (list === null || list === undefined) throw new Error('the notes list is missing');
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent);
}

describe('What if, with the season', () => {
  it('says nothing changed and lists the checks for the owner’s sentence', async () => {
    const result = partyOn();
    const outcome = whatIfOutcome(result, SAID);
    if (outcome.kind !== 'error') throw new Error('nothing should change');
    expect(outcome.message).toBe('The event is already outdoors.');
    const { field } = await tryChange(result, SAID);
    expect(field).toHaveAccessibleDescription(expect.stringContaining(outcome.message));
    expect(notesUnder(3)).toEqual(outcome.notes);
    expect(outcome.notes[0]).toMatch(/^Check: Only chilled shakes and ice-cream at 9 PM/);
    expect(outcome.notes.some((line) => line.startsWith('Not changed: the menu.'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Apply to my plan' })).not.toBeInTheDocument();
  });

  it('shows the checks a move outdoors brings, inside the result', async () => {
    const result = partyOn({ venue: 'indoor' });
    const outcome = whatIfOutcome(result, 'make it outdoor');
    if (outcome.kind !== 'impact') throw new Error('the move should apply');
    await tryChange(result, 'make it outdoor');
    expect(screen.getByRole('heading', { level: 3, name: 'What this changes' })).toBeVisible();
    expect(notesUnder(4)).toEqual(outcome.notes);
    expect(outcome.notes.join(' ')).toContain('An outdoor night on Fri, 1 Jan 2027');
  });

  it('keeps an indoor plan indoors for the same sentence', () => {
    const outcome = whatIfOutcome(partyOn({ venue: 'indoor' }), SAID);
    expect(outcome.kind).toBe('error');
    expect(outcome.notes.at(-2)).toMatch(/The event stays indoors\.$/);
  });
});
