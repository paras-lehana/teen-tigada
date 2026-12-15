/**
 * Hand edits on the budget split: set a line, lock lines, and the same edits through a what-if
 * sentence and a Plan B drill. Every expected figure is derived from the plan under test.
 */
import { describe, expect, it } from 'vitest';
import type {
  BudgetCategory,
  BudgetLine,
  EventPlan,
  Review,
  ReviewIssue,
} from '../schemas/planner.js';
import { fitToTotal, lineMoves, moveWords, setLine, shareOut } from '../tools/edits/budget-edit.js';
import { diffWords, editLine, keepLocks, reviewEdited } from '../tools/edits/plan-edit.js';
import { runDrill } from '../tools/drills/drills.js';
import { applyChange, parseChange } from '../tools/what-if/what-if.js';
import { amountAfterLine, namedLine } from '../tools/what-if/what-if-line.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const event = eventOf();
const plan = goodPlan(event);
const total = (lines: readonly BudgetLine[]): number => lines.reduce((sum, l) => sum + l.amount, 0);
const amountOf = (lines: readonly BudgetLine[], category: BudgetCategory): number =>
  lines.find((line) => line.category === category)?.amount ?? 0;

describe('shareOut', () => {
  it('shares whole rupees in proportion and adds up exactly', () => {
    expect(shareOut(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(shareOut(100, [3, 1])).toEqual([75, 25]);
    expect(shareOut(7, [0, 0])).toEqual([4, 3]);
    expect(shareOut(5, [])).toEqual([]);
  });
});

describe('setLine and fitToTotal', () => {
  it('sets one line and keeps the total, moving only unlocked lines', () => {
    const venue = amountOf(plan.budget, 'venue');
    const locks = new Set<BudgetCategory>(['decor']);
    const result = setLine(plan.budget, 'venue', 4_000, locks);
    if (!result.ok) throw new Error(result.error);
    expect(amountOf(result.value, 'venue')).toBe(4_000);
    expect(total(result.value)).toBe(total(plan.budget));
    expect(amountOf(result.value, 'decor')).toBe(amountOf(plan.budget, 'decor'));
    expect(lineMoves(plan.budget, result.value).map((move) => move.category)).toContain('food');
    expect(venue).not.toBe(4_000);
  });

  it('refuses a locked line, a line the others cannot pay for, and a bad amount', () => {
    expect(setLine(plan.budget, 'venue', 1, new Set(['venue']))).toMatchObject({ ok: false });
    const everyOther = new Set(
      plan.budget.map((line) => line.category).filter((c) => c !== 'food'),
    );
    const tooMuch = setLine(plan.budget, 'food', amountOf(plan.budget, 'food') + 1, everyOther);
    expect(tooMuch).toMatchObject({ ok: false });
    expect(setLine(plan.budget, 'venue', total(plan.budget) + 1)).toMatchObject({ ok: false });
    expect(setLine(plan.budget, 'venue', 1.5)).toMatchObject({ ok: false });
  });

  it('adds a missing line and fits a split to a new total around the locks', () => {
    const without = plan.budget.filter((line) => line.category !== 'printing_gifts');
    const added = setLine(without, 'printing_gifts', 1_000);
    if (!added.ok) throw new Error(added.error);
    expect(amountOf(added.value, 'printing_gifts')).toBe(1_000);
    const fitted = fitToTotal(plan.budget, total(plan.budget) + 9_999, new Set(['venue']));
    if (!fitted.ok) throw new Error(fitted.error);
    expect(total(fitted.value)).toBe(total(plan.budget) + 9_999);
    expect(amountOf(fitted.value, 'venue')).toBe(amountOf(plan.budget, 'venue'));
  });
});

describe('plan edits', () => {
  it('re-reviews an edit with the rules and keeps the model’s notes', () => {
    const note: ReviewIssue = {
      id: 'model-note',
      area: 'schedule',
      severity: 'low',
      source: 'model',
      fixBy: 'you',
      message: 'Rain is likely in the evening.',
      fix: 'Keep a tent on call.',
    };
    const previous: Review = { verdict: 'approved', issues: [note] };
    const options = { locks: new Set<BudgetCategory>(), today: TODAY };
    const edited = editLine(event, plan, previous, { category: 'venue', amount: 4_000 }, options);
    if (!edited.ok) throw new Error(edited.error);
    expect(edited.value.moves.some((move) => move.category === 'venue')).toBe(true);
    expect(edited.value.review.issues).toContainEqual(note);
    const again = reviewEdited(event, edited.value.plan, previous, TODAY);
    expect(again.issues.filter((issue) => issue.source === 'model')).toEqual([note]);
    const locked = { locks: new Set<BudgetCategory>(['venue']), today: TODAY };
    expect(
      editLine(event, plan, previous, { category: 'venue', amount: 4_000 }, locked),
    ).toMatchObject({
      ok: false,
    });
  });

  it('keeps an approved plan approved when only the AI’s advice is left on it', () => {
    const advice: ReviewIssue = {
      id: 'model-advice',
      area: 'checklist',
      severity: 'medium',
      source: 'model',
      fixBy: 'workhorse',
      message: 'Evening dew can damage the sound system.',
      fix: 'Keep a canopy over the stage.',
    };
    const before: Review = { verdict: 'approved', issues: [advice] };
    expect(reviewEdited(event, plan, before, TODAY)).toMatchObject({ verdict: 'approved' });
    const broken = { ...plan, budget: plan.budget.map((line) => ({ ...line, amount: 100 })) };
    expect(reviewEdited(event, broken, before, TODAY).verdict).toBe('send_back');
  });

  it('names a block that only ends later', () => {
    const last = plan.schedule.at(-1);
    if (last === undefined) throw new Error('the fixture has blocks');
    const longer = {
      ...plan,
      schedule: [...plan.schedule.slice(0, -1), { ...last, end: '20:07' }],
    };
    expect(diffWords({ event, plan }, { event, plan: longer })).toEqual([
      expect.stringContaining(`"${last.title}" now ends at 8:07 PM`),
    ]);
  });

  it('puts locked lines back after a repair and says what changed', () => {
    const repaired: EventPlan = {
      ...plan,
      budget: plan.budget.map((line) => ({
        ...line,
        amount: line.category === 'venue' ? line.amount + 500 : line.amount,
      })),
    };
    const kept = keepLocks(plan, repaired, total(plan.budget), new Set(['venue']));
    if (!kept.ok) throw new Error(kept.error);
    expect(amountOf(kept.value.budget, 'venue')).toBe(amountOf(plan.budget, 'venue'));
    expect(total(kept.value.budget)).toBe(total(plan.budget));
    expect(keepLocks(plan, repaired, total(plan.budget), new Set())).toEqual({
      ok: true,
      value: repaired,
    });
    const words = diffWords(
      { event, plan },
      { event: { ...event, guests: event.guests + 10 }, plan: kept.value },
    );
    expect(words[0]).toBe(`Guests: ${String(event.guests)} → ${String(event.guests + 10)}`);
    expect(moveWords({ category: 'decor', from: 18_000, to: 14_500 })).toBe(
      'Decor: ₹18,000 → ₹14,500',
    );
  });
});

describe('budget lines in what-if sentences', () => {
  it.each([
    ['venue costs 4000rs', 'venue', 4_000],
    ['décor cost cuts to 600rs', 'decor', 600],
    ['set catering to 2 lakh', 'food', 200_000],
    ['juice ₹5,000', 'food', 5_000],
    ['DJ 15k', 'entertainment', 15_000],
    ['venue for 300 guests costs 4000', 'venue', 4_000],
  ] as const)('reads "%s"', (sentence, category, amount) => {
    expect(parseChange(sentence, TODAY, event, plan)).toEqual({
      kind: 'line',
      category,
      amount,
    });
  });

  it('reads a step from the current line, and leaves times and moves alone', () => {
    const decor = amountOf(plan.budget, 'decor');
    expect(parseChange('cut decor by 20%', TODAY, event, plan)).toEqual({
      kind: 'line',
      category: 'decor',
      amount: Math.round(decor * 0.8),
    });
    expect(parseChange('decor down by 1000', TODAY, event, plan)).toEqual({
      kind: 'line',
      category: 'decor',
      amount: decor - 1_000,
    });
    expect(parseChange('move lunch to 1 PM', TODAY, event, plan)?.kind).toBe('move_block');
    expect(parseChange('lunch at 2 pm', TODAY, event, plan)).toBeUndefined();
    expect(namedLine('just words')).toBeUndefined();
    expect(amountAfterLine('venue at 6 pm', 5)).toBeUndefined();
  });

  it('applies a line change through the what-if engine, and refuses a locked line', () => {
    const impact = applyChange(
      event,
      plan,
      { kind: 'line', category: 'venue', amount: 4_000 },
      TODAY,
    );
    expect(impact.applied).toBe(true);
    expect(amountOf(impact.plan.budget, 'venue')).toBe(4_000);
    expect(total(impact.plan.budget)).toBe(event.budget);
    expect(impact.lines[0]).toMatch(
      /^Venue .* → ₹4,000: the ₹[\d,]+ goes to the other unlocked lines/,
    );
    const locked = applyChange(
      event,
      plan,
      { kind: 'line', category: 'venue', amount: 4_000 },
      TODAY,
      new Set(['venue']),
    );
    expect(locked.applied).toBe(false);
    expect(locked.lines[0]).toMatch(/locked/);
  });

  it('keeps locked lines through any other change', () => {
    const venue = amountOf(plan.budget, 'venue');
    const impact = applyChange(
      event,
      plan,
      { kind: 'budget', budget: event.budget + 20_000 },
      TODAY,
      new Set(['venue']),
    );
    expect(impact.applied).toBe(true);
    expect(amountOf(impact.plan.budget, 'venue')).toBe(venue);
    expect(total(impact.plan.budget)).toBe(event.budget + 20_000);
  });
});

describe('drills with locks', () => {
  it('returns the plan to apply, and holds money back when a moved line is locked', () => {
    const free = runDrill(event, plan, { disruption: 'food_short' }, TODAY);
    expect(free.plan.schedule).toEqual(free.after);
    expect(free.heldBack).toBeUndefined();
    const moved = free.budgetMoves.map((move) => move.category);
    const first = moved[0];
    if (first === undefined) return;
    const held = runDrill(event, plan, { disruption: 'food_short' }, TODAY, new Set([first]));
    expect(held.budgetMoves).toEqual([]);
    expect(held.heldBack).toMatch(/locked/);
    expect(held.plan.budget).toEqual(plan.budget);
  });
});
