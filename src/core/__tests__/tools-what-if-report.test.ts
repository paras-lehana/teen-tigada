/**
 * Tests for the what-if report every door shows: honest about what changed, and season-aware.
 *
 * Responsibility: the testers' sentences of 16 Dec read the way a person means them. The LED wall
 * and ice-cream on a New Year night change nothing, say so, and ask for a hot counter and a
 * canopy; the same words never move an indoor event outdoors; a change to what the event already
 * has is refused, alone or beside a real change; a vendor's quote sets its line at the total; the
 * reply never claims a change that was not made. Expected words come from the engines.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { whatIfCard } from '../assistant/cards.js';
import type { EventDetails } from '../schemas/planner.js';
import { applyChange } from '../tools/what-if/what-if.js';
import { NOTHING_ELSE } from '../tools/what-if/what-if-lines.js';
import { emptyReport, whatIfReply, whatIfReport } from '../tools/what-if/what-if-report.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const OWNER_SAID =
  'Place the main LED wall and audio mixing console in the open lawn with no canopy, and serve only chilled shakes and ice-cream 9:00 PM.';
const CLAIMS_A_CHANGE = /added|updated|done/i;
const NEW_YEAR_PARTY = eventOf({
  eventType: 'office_party',
  date: '2027-01-01',
  venue: 'outdoor',
  startTime: '19:00',
  guests: 80,
  budget: 150_000,
});
const INDOOR_PARTY = { ...NEW_YEAR_PARTY, venue: 'indoor' as const };

function report(said: string, event: EventDetails = NEW_YEAR_PARTY) {
  return whatIfReport({ said, event, plan: goodPlan(event), today: TODAY });
}

describe('the owner’s New Year sentence', () => {
  it('changes nothing on an outdoor plan, says so, and asks for warm food and a canopy', () => {
    const found = report(OWNER_SAID);
    const card = whatIfCard(found);
    expect(found.impact?.applied).toBe(false);
    expect(card).toMatchObject({ title: 'Nothing changed', tone: 'warn' });
    const [already, menu, gear, ...rest] = card.lines;
    expect(already).toBe('The event is already outdoors.');
    expect(menu).toMatch(/^Check: Only chilled shakes and ice-cream at 9 PM on Fri, 1 Jan 2027: /);
    expect(menu).toContain('°C');
    expect(menu).toContain('Add a hot counter (masala chai, coffee, soup');
    expect(gear).toMatch(/^Check: LED wall and sound desk in the open at night in January: /);
    expect(gear).toContain('under a canopy or waterproof cover');
    expect(rest[0]).toMatch(/^Not changed: the menu\./);
    expect(rest[1]).toMatch(/^Not changed: where the LED wall and sound desk stand\./);
    expect(rest.at(-1)).toContain('Open-Meteo.com');
    const reply = whatIfReply(found);
    expect(reply).toMatch(/^Nothing in the plan changed\. The event is already outdoors\./);
    expect(reply).not.toMatch(CLAIMS_A_CHANGE);
  });

  it('never moves an indoor event outdoors', () => {
    const found = report(OWNER_SAID, INDOOR_PARTY);
    expect(found.impact).toBeUndefined();
    expect(found.unread).toEqual(['menu', 'setup']);
    expect(found.notChanged.at(-1)).toMatch(/The event stays indoors\.$/);
    expect(whatIfCard(found).title).toBe('Nothing changed');
    const dj = report('keep the DJ console in the garden', INDOOR_PARTY);
    expect(dj.impact).toBeUndefined();
    expect(dj.unread).toEqual(['setup']);
    expect(report('shift the party to the garden', INDOOR_PARTY).impact?.event.venue).toBe(
      'outdoor',
    );
  });
});

describe('changes to what the event already has', () => {
  it('refuses a date it already has, and still checks the cold menu', () => {
    const found = report('serve only cold drinks and ice creams on 1 jan');
    expect(found.impact?.applied).toBe(false);
    expect(found.impact?.lines[0]).toBe('The event is already on Fri, 1 Jan 2027.');
    expect(found.cautions.map((issue) => issue.id)).toEqual(['season-cold-menu']);
    expect(whatIfReply(found)).not.toMatch(CLAIMS_A_CHANGE);
  });

  it('applies the real part of several changes and drops the part that changes nothing', () => {
    const plan = goodPlan(NEW_YEAR_PARTY);
    const changes = [
      { kind: 'venue', venue: 'outdoor' },
      { kind: 'guests', guests: 120 },
    ] as const;
    const impact = applyChange(NEW_YEAR_PARTY, plan, { kind: 'several', changes }, TODAY);
    expect(impact.applied).toBe(true);
    expect(impact.change).toEqual({ kind: 'several', changes: [changes[1]] });
    const none = applyChange(
      NEW_YEAR_PARTY,
      plan,
      { kind: 'several', changes: [changes[0]] },
      TODAY,
    );
    expect(none.applied).toBe(false);
    expect(none.lines).toEqual(['The event is already outdoors.']);
  });
});

describe('plain changes', () => {
  it('shows a change with nothing to check as it was, in the reply code wrote', () => {
    const june = eventOf({ date: '2027-06-12' });
    const found = report('make it 300 guests', june);
    expect(found.cautions).toEqual([]);
    expect(whatIfCard(found)).toMatchObject({ title: 'What changes', tone: 'ok' });
    expect(whatIfReply(found)).toBe('Here is what that change does to your plan.');
  });

  it('warns about the season a change brings in, without the line that says nothing else moves', () => {
    const found = report('make it outdoor', INDOOR_PARTY);
    const card = whatIfCard(found);
    expect(found.cautions.map((issue) => issue.id)).toContain('season-cold-guests');
    expect(card.tone).toBe('warn');
    expect(card.lines).not.toContain(NOTHING_ELSE);
    expect(card.lines[1]).toMatch(/^Check: /);
  });

  it('reads a vendor’s quote as its line at the total', () => {
    const said =
      'Sound & truss vendor quoted Rs 42,000 + Rs 6,000 generator diesel + 18% GST = 56,640';
    const found = report(said, INDOOR_PARTY);
    expect(found.impact?.change).toEqual({ kind: 'line', category: 'logistics', amount: 56_640 });
    expect(found.impact?.lines[0]).toMatch(/^Logistics ₹[\d,]+ → ₹56,640: /);
  });

  it('has nothing to say about words that are not a change', () => {
    expect(emptyReport(report('purple elephants'))).toBe(true);
    expect(emptyReport(report('serve kulfi'))).toBe(false);
  });
});
