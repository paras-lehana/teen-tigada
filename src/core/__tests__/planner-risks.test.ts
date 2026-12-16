/**
 * Tests for the soft risks and the review assembly.
 *
 * Responsibility: offline soft risks appear only when they apply, in a fixed order, and never
 * loop the trio; the review puts rule issues first, then the season's cautions (the rain caution
 * replaced the old monsoon note), numbers model risks and caps the list.
 * Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { type EventPlan, MAX_REVIEW_ISSUES, type ModelRisks } from '../schemas/planner.js';
import { reviewPlan, verdictFor } from '../planner/checks.js';
import { buildReview, softRisksOffline } from '../planner/risks.js';
import { seasonIssues } from '../planner/season.js';
import { TODAY, eventOf, goodPlan, idsOf } from './planner-fixtures.js';

describe('softRisksOffline', () => {
  it('raises crowd and lighting risks only when they apply', () => {
    const monsoon = eventOf({ venue: 'outdoor', date: '2027-07-10', guests: 300 });
    expect(idsOf(softRisksOffline(monsoon))).toEqual(['soft-crowd', 'soft-lighting']);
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

describe('buildReview', () => {
  const event = eventOf({ venue: 'outdoor', date: '2027-07-10' });
  const plan = goodPlan(event);

  it('uses the season and the offline soft risks when the model did not answer', () => {
    const review = buildReview(event, plan, TODAY, undefined);
    expect(review.issues).toEqual([
      ...reviewPlan(event, plan, TODAY),
      ...seasonIssues({ event, plan }),
      ...softRisksOffline(event),
    ]);
    expect(idsOf(review.issues)).toContain('season-rain');
    expect(idsOf(review.issues)).not.toContain('soft-monsoon');
    expect(review.verdict).toBe('approved');
  });

  it('numbers model risks after the rule issues and sends back a medium one', () => {
    const broken = { ...plan, budget: plan.budget.map((l) => ({ ...l, amount: l.amount + 1 })) };
    const risks: ModelRisks = {
      risks: [{ area: 'checklist', severity: 'medium', message: 'No rain plan.', fix: 'Tents.' }],
    };
    const review = buildReview(event, broken, TODAY, risks);
    expect(idsOf(review.issues)).toEqual(['budget-over', 'season-rain', 'risk-1']);
    expect(review.issues.at(-1)).toMatchObject({ source: 'model', fixBy: 'workhorse' });
    expect(review.verdict).toBe('send_back');
  });

  it('lets model risks send the plan back only on the first review', () => {
    const risks: ModelRisks = {
      risks: [{ area: 'checklist', severity: 'high', message: 'No rain plan.', fix: 'Tents.' }],
    };
    expect(buildReview(event, plan, TODAY, risks, 0).verdict).toBe('send_back');
    const later = buildReview(event, plan, TODAY, risks, 1);
    expect(later.issues.at(-1)).toMatchObject({ id: 'risk-1', severity: 'high', source: 'model' });
    expect(later.verdict).toBe(verdictFor(reviewPlan(event, plan, TODAY)));
    expect(later.verdict).toBe('approved');
  });

  it('caps the list at the contract limit, keeping rule issues first', () => {
    const risk = { area: 'checklist', severity: 'low', message: 'A risk.', fix: 'A fix.' } as const;
    const broken: EventPlan = {
      schedule: [{ start: '23:00', end: '05:00', title: 'Night', owner: 'DJ' }],
      budget: [{ category: 'venue', amount: event.budget * 2, note: 'Hall' }],
      checklist: [{ task: 'Plan', category: 'food', daysBefore: 365, owner: 'Host' }],
    };
    const ruleCount = reviewPlan(event, broken, TODAY).length;
    const seasonCount = seasonIssues({ event, plan: broken }).length;
    const review = buildReview(event, broken, TODAY, { risks: [risk, risk, risk, risk] });
    expect(review.issues.length).toBe(Math.min(MAX_REVIEW_ISSUES, ruleCount + seasonCount + 4));
    expect(review.issues.slice(0, ruleCount).every((i) => i.source === 'rule')).toBe(true);
  });
});
