/**
 * Tests for the event kit.
 *
 * Responsibility: the invite carries the Indian-format date, the start time, the venue kind and an
 * RSVP or sign-up line; host-typed names are cleaned; deadlines never fall before today; sponsor
 * tiers are 5, 10 and 20 percent of the budget rounded to ₹500 and always rising; the crew adds
 * up to one volunteer per 25 guests (at least two); the form fits the event type and the food
 * notes; the same input gives the same kit. Expected figures are derived, not typed. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { addDaysIso } from '../dates.js';
import { countOf, formatInr } from '../format.js';
import { MAX_GUESTS, MIN_BUDGET_INR } from '../schemas/planner.js';
import {
  GUESTS_PER_VOLUNTEER,
  buildEventKit,
  sponsorTiers,
  volunteerCount,
} from '../tools/event-kit.js';
import { clockWords, indianDate } from '../tools/plan-words.js';
import { EVERY_TYPE, TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const TIER_STEP = 500;

describe('buildEventKit', () => {
  it.each(EVERY_TYPE)('writes an invite with the date, time and venue ($eventType)', (event) => {
    const plan = goodPlan(event);
    const kit = buildEventKit(event, plan, { today: TODAY });
    expect(kit.invite).toContain(`Date: ${indianDate(event.date)}`);
    expect(kit.invite).toContain(clockWords(plan.schedule[0]?.start ?? ''));
    expect(kit.invite).toContain('indoors');
    expect(kit.invite).toMatch(/^(RSVP|Register) by /m);
    expect(kit.poster.subline).toContain(indianDate(event.date));
    expect(kit.poster.details.length).toBeGreaterThan(0);
    expect(kit.registration.closesOn).toBe(addDaysIso(event.date, -1));
  });

  it('asks guests of a private party to RSVP three days ahead', () => {
    const event = eventOf();
    const kit = buildEventKit(event, goodPlan(event));
    expect(kit.invite).toContain(`RSVP by ${indianDate(addDaysIso(event.date, -3))}`);
    expect(kit.invite).toContain('You are invited to our birthday party!');
    expect(kit.registration.title).toBe('Register for the birthday party');
  });

  it('uses the host’s cleaned name, host and place', () => {
    const event = eventOf({ eventType: 'workshop', venue: 'outdoor' });
    const kit = buildEventKit(event, goodPlan(event), {
      name: '  Code‮ Sprint ',
      host: 'Asha',
      place: 'COEP lawns',
    });
    expect(kit.poster.headline).toBe('Code Sprint');
    expect(kit.invite).toContain('Venue: COEP lawns, open air');
    expect(kit.invite.split('\n').at(-1)).toBe('From Asha');
    expect(kit.sponsorEmail.subject).toBe(
      `Sponsor Code Sprint: ${countOf(event.guests, 'guest')} on ${indianDate(event.date)}`,
    );
    expect(kit.sponsorEmail.body).toContain('We are hosting Code Sprint, a workshop');
  });

  it('keeps every deadline on or after today for an event today', () => {
    const event = eventOf({ date: TODAY });
    const kit = buildEventKit(event, goodPlan(event), { today: TODAY });
    expect(kit.registration.closesOn).toBe(TODAY);
    expect(kit.invite).toContain(`RSVP by ${indianDate(TODAY)}`);
  });

  it('writes a sponsor email with the guest count and every tier', () => {
    const event = eventOf({ guests: 120 });
    const kit = buildEventKit(event, goodPlan(event));
    expect(kit.sponsorEmail.body).toContain(countOf(120, 'guest'));
    for (const tier of kit.sponsorTiers) {
      expect(kit.sponsorEmail.body).toContain(`${tier.name}, ${formatInr(tier.amount)}`);
    }
    expect(kit.sponsorEmail.body).toContain('[Your name]');
  });

  it('builds a form that fits the event and its food notes', () => {
    const fest = eventOf({ eventType: 'college_fest', notes: 'Pure veg food only' });
    const form = buildEventKit(fest, goodPlan(fest)).registration.fields;
    const labels = form.map((field) => field.label);
    expect(labels).toEqual(expect.arrayContaining(['Full name', 'WhatsApp number', 'College']));
    expect(form.find((field) => field.label === 'Email')?.required).toBe(true);
    expect(form.find((field) => field.label === 'Food preference')?.options).toEqual([
      'Veg',
      'Jain',
      'Vegan',
    ]);
    const party = eventOf();
    const partyForm = buildEventKit(party, goodPlan(party)).registration.fields;
    expect(partyForm.find((field) => field.label === 'Email')?.required).toBe(false);
    expect(partyForm.find((field) => field.label === 'Food preference')?.options).toContain(
      'Non-veg',
    );
    const workshop = eventOf({ eventType: 'workshop' });
    const workshopForm = buildEventKit(workshop, goodPlan(workshop)).registration.fields;
    expect(workshopForm.map((field) => field.label)).toContain('Experience level');
  });

  it('is deterministic', () => {
    const event = eventOf({ eventType: 'meetup' });
    const plan = goodPlan(event);
    expect(buildEventKit(event, plan, { today: TODAY })).toEqual(
      buildEventKit(event, plan, { today: TODAY }),
    );
  });
});

describe('sponsorTiers', () => {
  it.each([MIN_BUDGET_INR, 37_250, 200_000, 10_000_000])(
    'rounds 5, 10 and 20 percent of ₹%i to ₹500 and keeps them rising',
    (budget) => {
      const amounts = sponsorTiers(budget).map((tier) => tier.amount);
      const shares = [0.05, 0.1, 0.2].map(
        (share) => Math.round((budget * share) / TIER_STEP) * TIER_STEP,
      );
      amounts.forEach((amount, index) => {
        expect(amount % TIER_STEP).toBe(0);
        expect(amount).toBeGreaterThanOrEqual(shares[index] ?? 0);
        expect(amount).toBeGreaterThan(amounts[index - 1] ?? 0);
      });
    },
  );

  it('prices a roomy budget at exactly its shares', () => {
    const budget = 200_000;
    expect(sponsorTiers(budget).map((tier) => tier.amount)).toEqual(
      [0.05, 0.1, 0.2].map((share) => budget * share),
    );
  });
});

describe('volunteers', () => {
  it.each([1, 10, 49, 60, 400, MAX_GUESTS])('adds up to the crew for %i guests', (guests) => {
    const expected = Math.max(2, Math.ceil(guests / GUESTS_PER_VOLUNTEER));
    expect(volunteerCount(guests)).toBe(expected);
    const event = eventOf({ guests, budget: 10_000_000 });
    const crew = buildEventKit(event, goodPlan(event)).volunteers;
    expect(crew.reduce((sum, role) => sum + role.count, 0)).toBe(expected);
    expect(crew.every((role) => role.count > 0 && role.tasks.length > 0)).toBe(true);
    expect(crew.every((role) => / (AM|PM) to \d/.test(role.shift))).toBe(true);
  });

  it('folds empty roles into their partners on a small crew', () => {
    const event = eventOf({ guests: 10 });
    const crew = buildEventKit(event, goodPlan(event)).volunteers;
    expect(crew.map((role) => role.role)).toEqual([
      'Registration desk, food and water',
      'Stage and programme, safety and guest help',
    ]);
  });

  it('reminds an outdoor crew of the quiet hours', () => {
    const event = eventOf({ venue: 'outdoor', guests: 200 });
    const crew = buildEventKit(event, goodPlan(event)).volunteers;
    expect(crew.flatMap((role) => role.tasks).join(' ')).toContain('10 PM');
  });
});
