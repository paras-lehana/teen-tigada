/**
 * Tests for reading what people really type when a plan changes or something goes wrong.
 *
 * Responsibility: the testers' own sentences (16 Dec) and their neighbours: a budget named as the
 * new figure ("cut the budget to 18k", "overall budget is now 18k") is never read as a step, a step
 * ("by 5k", "5k kam") is never read as the figure, two changes in one message are both read, an old
 * figure ("from 25k") is ignored, and Plan B reads cancelled entertainment, a typo ("cancled"),
 * late guests, and who is late in the clause that says "late" (the birthday person, the bride,
 * the groom, the couple, the chief guest), with the guests already there and what they need, and
 * how well the drill fits. Each case states the figures a person expects for an event of 40
 * guests and ₹25,000. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import type { EventDetails } from '../schemas/planner.js';
import { type DrillFit, matchDisruption, readSituation } from '../tools/drills/drills.js';
import { type PlanChange, applyChange, parseChange } from '../tools/what-if/what-if.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const SMALL: EventDetails = eventOf({ guests: 40, budget: 25_000 });

/** The guests and budget a change leaves, as a person reads them; unread figures stay as they were. */
function figuresAfter(change: PlanChange | undefined): { guests: number; budget: number } {
  const changes = change === undefined ? [] : change.kind === 'several' ? change.changes : [change];
  let figures = { guests: SMALL.guests, budget: SMALL.budget };
  for (const one of changes) {
    if (one.kind === 'guests') figures = { ...figures, guests: one.guests };
    if (one.kind === 'budget') figures = { ...figures, budget: one.budget };
  }
  return figures;
}

/** [what was typed, guests after, budget after] for 40 guests and ₹25,000. */
const FIGURES: readonly (readonly [string, number, number])[] = [
  // The testers' sentences.
  ['overall budget is now 18k and 50 more guests are comming', 90, 18_000],
  ['cut the budget to 18k and 30 more guests are coming', 70, 18_000],
  ['make the overall budget 18k from 25k', 40, 18_000],
  // Budget named as the new figure.
  ['cut the budget to 18k', 40, 18_000],
  ['reduce the budget to 18,000', 40, 18_000],
  ['budget 18k kar do', 40, 18_000],
  ['make the budget 18k', 40, 18_000],
  ['budget is 18000 now', 40, 18_000],
  ['our budget is only 18k', 40, 18_000],
  ['set the budget at 18k', 40, 18_000],
  ['budget reduced to 18k', 40, 18_000],
  ['new budget 18k', 40, 18_000],
  ['we can only spend 18k', 40, 18_000],
  ['budget 2 lakh', 40, 200_000],
  ['total budget 30k', 40, 30_000],
  ['increase the budget to 30k', 40, 30_000],
  ['budget badha ke 30k kar do', 40, 30_000],
  ['budget 25k se 18k kar do', 40, 18_000],
  ['budget 25k se ghata ke 18k', 40, 18_000],
  ['budget cut kar do 18k tak', 40, 18_000],
  // Budget steps.
  ['cut the budget by 5k', 40, 20_000],
  ['reduce budget by 5000', 40, 20_000],
  ['increase the budget by 10k', 40, 35_000],
  ['add 5k to the budget', 40, 30_000],
  ['budget 5k kam karo', 40, 20_000],
  ['5k more budget', 40, 30_000],
  // Guests.
  ['50 more guests are coming now', 90, 25_000],
  ['we are now 60 guests', 60, 25_000],
  ['10 guests won’t come', 30, 25_000],
  ["5 people can't come", 35, 25_000],
  ['10 guests will not come', 30, 25_000],
  ['increase guests from 40 to 70', 70, 25_000],
  ['add 30 people', 70, 25_000],
  ['30 aur log aa rahe hain', 70, 25_000],
  ['20 log kam aayenge', 20, 25_000],
  ['guests 40 se 60 ho gaye', 60, 25_000],
  ['make it 100 guests', 100, 25_000],
  // Two changes in one message, in any order.
  ['50 more guests and budget up by 10k', 90, 35_000],
  ['30 more guests are coming, budget is now 18k', 70, 18_000],
  ['budget 18k kar do aur 20 log zyada aayenge', 60, 18_000],
  ['guests now 60; budget cut to 20k', 60, 20_000],
  ['budget is 18k, guests are 70', 70, 18_000],
  ['20 more people and 5k less budget', 60, 20_000],
  ['add 10 guests, remove 5k from budget', 50, 20_000],
  ['can we do it in 18k with 60 people?', 60, 18_000],
];

describe('figures a person expects from a change', () => {
  it.each(FIGURES)('"%s" → %i guests, ₹%i', (text, guests, budget) => {
    const plan = goodPlan(SMALL);
    expect(figuresAfter(parseChange(text, TODAY, SMALL, plan))).toEqual({ guests, budget });
  });

  it('never reads minutes or a clock time as a head count', () => {
    for (const text of [
      'guests are arriving 30min late',
      'people come at 7 pm',
      'guests at 6:30',
    ]) {
      expect(parseChange(text, TODAY, SMALL)?.kind).not.toBe('guests');
    }
  });

  it('applies both changes of one message and undoes them together', () => {
    const plan = goodPlan(SMALL);
    const change = parseChange('budget is now 18k and 50 more guests', TODAY, SMALL, plan);
    expect(change?.kind).toBe('several');
    if (change === undefined) return;
    const impact = applyChange(SMALL, plan, change, TODAY);
    expect(impact.applied).toBe(true);
    expect([impact.event.guests, impact.event.budget]).toEqual([90, 18_000]);
    expect(impact.lines.join(' ')).toMatch(/Guests 40 → 90/);
    expect(impact.lines.join(' ')).toMatch(/₹25,000 → ₹18,000/);
  });

  it('reads a line and a venue next to other changes', () => {
    const plan = goodPlan(SMALL);
    const lines = parseChange('cut décor by 20% and add 5k to food', TODAY, SMALL, plan);
    expect(lines?.kind).toBe('several');
    const outdoor = parseChange('make it outdoor and 50 more guests', TODAY, SMALL, plan);
    expect(outdoor).toEqual({
      kind: 'several',
      changes: [
        { kind: 'venue', venue: 'outdoor' },
        { kind: 'guests', guests: 90 },
      ],
    });
  });

  it('refuses all changes of a message when one cannot be made', () => {
    const plan = goodPlan(SMALL);
    const change = parseChange('budget is now 500 and 50 more guests', TODAY, SMALL, plan);
    if (change === undefined) throw new Error('expected a change');
    const impact = applyChange(SMALL, plan, change, TODAY);
    expect(impact.applied).toBe(false);
    expect(impact.event).toBe(SMALL);
  });
});

/** [what was typed, the drill, the minutes or vendor it should carry]. */
const DRILLS: readonly (readonly [string, string, Record<string, unknown>])[] = [
  ['Entertainment and games are cancled', 'vendor_no_show', { vendor: 'entertainment' }],
  ['the DJ cancelled', 'vendor_no_show', { vendor: 'entertainment' }],
  ['the band backed out', 'vendor_no_show', { vendor: 'entertainment' }],
  ['caterer did not come', 'vendor_no_show', { vendor: 'food' }],
  ['guests are arriving 30min late', 'guests_late', { delayMinutes: 30 }],
  ['mehmaan der se aa rahe hain', 'guests_late', {}],
  ['people are coming 45 minutes late', 'guests_late', { delayMinutes: 45 }],
  ['the chief guest is late by an hour', 'speaker_late', { delayMinutes: 60, who: 'chief_guest' }],
  ['the CEO is late by 20 minutes', 'speaker_late', { delayMinutes: 20, who: 'ceo' }],
  ['speaker is 45 minutes late', 'speaker_late', { delayMinutes: 45 }],
  ['the singer is late', 'speaker_late', {}],
  // The tester's sentence (16 Dec): the birthday person is late, the guests are already there.
  [
    'Birthday person is stuck in traffic-arriving 45 mins late, and 25 guests are already hungry at the venue.',
    'guest_of_honour_late',
    { delayMinutes: 45, who: 'birthday_person', presentGuests: 25, needs: ['hungry'] },
  ],
  ['birthday boy abhi tak nahi aaya', 'guest_of_honour_late', { who: 'birthday_person' }],
  [
    'the birthday girl is 30 minutes late',
    'guest_of_honour_late',
    { delayMinutes: 30, who: 'birthday_person' },
  ],
  [
    'the bride is not ready yet, 30 minutes late',
    'guest_of_honour_late',
    { delayMinutes: 30, who: 'bride' },
  ],
  ['groom is late by 40 minutes', 'guest_of_honour_late', { delayMinutes: 40, who: 'groom' }],
  ["the groom's cab is stuck", 'guest_of_honour_late', { who: 'groom' }],
  ['the bride and groom are stuck in traffic', 'guest_of_honour_late', { who: 'couple' }],
  ['the couple is stuck in traffic', 'guest_of_honour_late', { who: 'couple' }],
  ['Birthday person or couple is late', 'guest_of_honour_late', {}],
  ['speaker is late and 25 guests are already here', 'speaker_late', { presentGuests: 25 }],
];

describe('Plan B reads what went wrong', () => {
  it.each(DRILLS)('"%s" → %s', (text, disruption, details) => {
    expect(matchDisruption(text)).toEqual({ disruption, ...details });
  });
});

/** [what was typed, how well the closest drill fits, other drills named]. */
const FITS: readonly (readonly [string, DrillFit, readonly string[]])[] = [
  ['speaker is 45 minutes late', 'exact', []],
  ['the birthday boy is late and 25 guests are already hungry', 'covered', []],
  ['the birthday boy is late and the cake fell', 'partial', []],
  ['the DJ cancelled, and it is raining', 'partial', ['vendor_no_show']],
  ['guests are hungry and the food is not ready', 'none', []],
];

describe('Plan B says how well a drill fits the words', () => {
  it.each(FITS)('"%s" → %s', (text, fit, also) => {
    const read = readSituation(text);
    expect(read.fit).toBe(fit);
    expect(read.also).toEqual(also);
    expect(read.problem).toBe(true);
  });

  it('reads small talk as no problem at all', () => {
    expect(readSituation('hello, how are you?')).toMatchObject({ fit: 'none', problem: false });
  });
});
