/**
 * Tests for the soft risks, the review assembly and the model-answer guards.
 *
 * Responsibility: offline soft risks appear only when they apply and never loop the trio; the
 * model-risk guard drops risks that state figures the event and plan do not hold; the review
 * puts rule issues first, numbers model risks and caps the list; the Mastermind and Workhorse
 * guards accept good answers and reject broken ones. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import {
  type EventPlan,
  MAX_REVIEW_ISSUES,
  type MastermindOutput,
  type ModelRisks,
} from '../schemas/planner.js';
import { reviewPlan, verdictFor } from '../planner/checks.js';
import { guardMastermind, guardWorkhorseDraft, guardWorkhorseFix } from '../planner/guards.js';
import { mastermindOffline } from '../planner/offline.js';
import { buildReview, guardModelRisks, softRisksOffline } from '../planner/risks.js';
import { TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

describe('softRisksOffline', () => {
  it('raises monsoon, crowd and lighting risks only when they apply', () => {
    const monsoon = eventOf({ venue: 'outdoor', date: '2027-07-10', guests: 300 });
    expect(idsOf(softRisksOffline(monsoon))).toEqual([
      'soft-monsoon',
      'soft-crowd',
      'soft-lighting',
    ]);
    const indoor = eventOf({ date: '2027-07-10' });
    expect(softRisksOffline(indoor)).toEqual([]);
    const morning = eventOf({ eventType: 'workshop', venue: 'outdoor', date: '2027-01-10' });
    expect(softRisksOffline(morning)).toEqual([]);
  });

  it('never sends a plan back on its own', () => {
    const risky = eventOf({ venue: 'outdoor', date: '2027-08-01', guests: 900 });
    expect(verdictFor(softRisksOffline(risky))).toBe('approved');
  });
});

describe('guardModelRisks', () => {
  const event = eventOf({ venue: 'outdoor' });
  const plan = goodPlan(event);

  it('keeps risks whose figures are in the event or plan, and drops invented ones', () => {
    const output: ModelRisks = {
      risks: [
        { area: 'checklist', severity: 'medium', message: 'No rain plan.', fix: 'Book tents.' },
        { area: 'budget', severity: 'high', message: 'Over by ₹98,765.', fix: 'Cut it.' },
        {
          area: 'schedule',
          severity: 'low',
          message: `Music must stop by 22:00 for ${event.guests} guests.`,
          fix: 'End by 10 PM.',
        },
      ],
    };
    const guarded = guardModelRisks(output, event, plan, TODAY);
    expect(guarded.ok && guarded.value.risks.map((r) => r.message)).toEqual([
      'No rain plan.',
      `Music must stop by 22:00 for ${event.guests} guests.`,
    ]);
  });
});

describe('buildReview', () => {
  const event = eventOf({ venue: 'outdoor', date: '2027-07-10' });
  const plan = goodPlan(event);

  it('uses the offline soft risks when the model did not answer', () => {
    const review = buildReview(event, plan, TODAY, undefined);
    expect(review.issues).toEqual([...reviewPlan(event, plan, TODAY), ...softRisksOffline(event)]);
    expect(review.verdict).toBe('approved');
  });

  it('numbers model risks after the rule issues and sends back a medium one', () => {
    const broken = { ...plan, budget: plan.budget.map((l) => ({ ...l, amount: l.amount + 1 })) };
    const risks: ModelRisks = {
      risks: [{ area: 'checklist', severity: 'medium', message: 'No rain plan.', fix: 'Tents.' }],
    };
    const review = buildReview(event, broken, TODAY, risks);
    expect(idsOf(review.issues)).toEqual(['budget-over', 'risk-1']);
    expect(review.issues[1]).toMatchObject({ source: 'model', fixBy: 'workhorse' });
    expect(review.verdict).toBe('send_back');
  });

  it('lets model risks send the plan back only on the first review', () => {
    const risks: ModelRisks = {
      risks: [{ area: 'checklist', severity: 'high', message: 'No rain plan.', fix: 'Tents.' }],
    };
    expect(buildReview(event, plan, TODAY, risks, 0).verdict).toBe('send_back');
    const later = buildReview(event, plan, TODAY, risks, 1);
    expect(later.issues.at(-1)).toMatchObject({ id: 'risk-1', severity: 'low', source: 'model' });
    expect(later.verdict).toBe(verdictFor(reviewPlan(event, plan, TODAY)));
  });

  it('caps the list at the contract limit, keeping rule issues first', () => {
    const risk = { area: 'checklist', severity: 'low', message: 'A risk.', fix: 'A fix.' } as const;
    const broken: EventPlan = {
      schedule: [{ start: '23:00', end: '05:00', title: 'Night', owner: 'DJ' }],
      budget: [{ category: 'venue', amount: event.budget * 2, note: 'Hall' }],
      checklist: [{ task: 'Plan', category: 'food', daysBefore: 365, owner: 'Host' }],
    };
    const ruleCount = reviewPlan(event, broken, TODAY).length;
    const review = buildReview(event, broken, TODAY, { risks: [risk, risk, risk, risk] });
    expect(review.issues.length).toBe(Math.min(MAX_REVIEW_ISSUES, ruleCount + 4));
    expect(review.issues.slice(0, ruleCount).every((i) => i.source === 'rule')).toBe(true);
  });
});

describe('Mastermind and Workhorse guards', () => {
  const event = eventOf();
  const plan = goodPlan(event);
  const steps: MastermindOutput = mastermindOffline(event, TODAY);

  it('accepts steps covering every area with unique ids', () => {
    expect(guardMastermind(steps).ok).toBe(true);
  });

  it.each([
    ['a missing area', { ...steps, steps: steps.steps.filter((s) => s.area !== 'budget') }],
    ['a repeated id', { ...steps, steps: steps.steps.map((s) => ({ ...s, id: 'same' })) }],
  ])('rejects steps with %s', (_label, output) => {
    expect(guardMastermind(output).ok).toBe(false);
  });

  it('accepts a draft with arithmetic mistakes but rejects a repeated budget line', () => {
    const overspent = { ...plan, budget: plan.budget.map((l) => ({ ...l, amount: l.amount * 3 })) };
    expect(guardWorkhorseDraft(overspent).ok).toBe(true);
    const [first] = plan.budget;
    const repeated = { ...plan, budget: first === undefined ? [] : [first, first] };
    expect(guardWorkhorseDraft(repeated).ok).toBe(false);
    expect(guardWorkhorseFix(repeated, event, TODAY).ok).toBe(false);
  });

  it('accepts a fix only when no rule would send it back', () => {
    const overspent = { ...plan, budget: plan.budget.map((l) => ({ ...l, amount: l.amount * 3 })) };
    expect(guardWorkhorseFix(overspent, event, TODAY).ok).toBe(false);
    expect(guardWorkhorseFix(plan, event, TODAY).ok).toBe(true);
  });
});
