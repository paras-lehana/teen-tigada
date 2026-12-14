/**
 * The first four tools on a real plan (the offline Workhorse's, for an outdoor fest two months
 * out): What if shows core's impact for a chip and says plainly what it cannot read or refuses;
 * the drill shows the cascade, three numbered steps and messages to copy or send; budget risk
 * shows core's verdict, an SVG histogram drawn by attributes with a text table, and a ledger
 * that reruns on an edit; the reality check lists permissions with their sureness and letters,
 * and the big days on the date. Every expected value comes from core, never typed in.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addDaysIso } from '../../core/dates.js';
import { formatPercent } from '../../core/format.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { PRODUCT } from '../../core/product.js';
import { type EventDetailsInput, eventDetailsSchema } from '../../core/schemas/index.js';
import {
  HISTOGRAM_BINS,
  defaultAssumptions,
  simulateBudget,
} from '../../core/tools/budget-risk.js';
import { DEFAULT_DELAY } from '../../core/tools/drills/drill-data.js';
import { DISRUPTION_LABELS, runDrill } from '../../core/tools/drills/drills.js';
import { calendarOverlapping } from '../../core/tools/reality/india-calendar.js';
import { permissionLetter, realityCheck } from '../../core/tools/reality/reality-check.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { BudgetRiskTab } from '../toolkit/a/BudgetRiskTab.js';
import { DRILL_FIGURE_LABELS } from '../toolkit/a/drill-model.js';
import { DrillTab } from '../toolkit/a/DrillTab.js';
import { RealityTab } from '../toolkit/a/RealityTab.js';
import { LIKELY_COST_ERROR, withLikely } from '../toolkit/a/risk-model.js';
import {
  WHAT_IF_EMPTY,
  WHAT_IF_UNCLEAR,
  whatIfExamples,
  whatIfOutcome,
} from '../toolkit/a/what-if-model.js';
import { WhatIfTab } from '../toolkit/a/WhatIfTab.js';
import type { ToolTab } from '../toolkit/types.js';

const TODAY = indiaToday();

function resultOf(overrides: Partial<EventDetailsInput> = {}): TrioResult {
  const event = eventDetailsSchema.parse({
    eventType: 'college_fest',
    date: addDaysIso(TODAY, 60),
    budget: 150_000,
    guests: 300,
    venue: 'outdoor',
    startTime: '10:00',
    ...overrides,
  });
  const plan = workhorseOffline(event, TODAY);
  return { event, plan, review: { verdict: 'approved', issues: [] }, today: TODAY };
}

function show(Tool: ToolTab, result = resultOf()) {
  const onNotice = vi.fn();
  const view = render(<Tool result={result} turns={[]} onNotice={onNotice} />);
  return { onNotice, view, user: userEvent.setup() };
}

describe('What if', () => {
  it('runs an example chip and shows the engine’s impact', async () => {
    const result = resultOf();
    const { onNotice, user } = show(WhatIfTab, result);
    const examples = whatIfExamples(result);
    expect(examples.length).toBeGreaterThanOrEqual(4);
    for (const example of examples) expect(whatIfOutcome(result, example).kind).toBe('impact');
    const outcome = whatIfOutcome(result, '50 more guests');
    if (outcome.kind !== 'impact') throw new Error('the example should apply');

    await user.click(screen.getByRole('button', { name: '50 more guests' }));
    expect(screen.getByRole('textbox', { name: 'What would you change?' })).toHaveValue(
      '50 more guests',
    );
    for (const line of outcome.impact.lines) expect(screen.getByText(line)).toBeInTheDocument();
    expect(onNotice).toHaveBeenCalledWith(outcome.impact.lines[0]);
  });

  it('says so in the field when a change is empty, unclear or refused', async () => {
    const result = resultOf();
    const { user } = show(WhatIfTab, result);
    const field = screen.getByRole('textbox', { name: 'What would you change?' });
    await user.click(screen.getByRole('button', { name: 'Try this change' }));
    expect(field).toHaveAccessibleDescription(expect.stringContaining(WHAT_IF_EMPTY));
    await user.type(field, 'purple elephants{Enter}');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(expect.stringContaining(WHAT_IF_UNCLEAR));
    const refused = whatIfOutcome(result, 'make it 99999 guests');
    if (refused.kind !== 'error') throw new Error('the engine should refuse 99999 guests');
    await user.clear(field);
    await user.type(field, 'make it 99999 guests{Enter}');
    expect(field).toHaveAccessibleDescription(expect.stringContaining(refused.message));
    expect(screen.queryByRole('heading', { name: 'What this changes' })).not.toBeInTheDocument();
  });
});

describe('Plan B drill', () => {
  it('shows the knock-on effects, three numbered steps and messages to copy or send', async () => {
    const result = resultOf();
    const { onNotice, user } = show(DrillTab, result);
    const pick = screen.getByRole('button', { name: DISRUPTION_LABELS.heavy_rain });
    await user.click(pick);
    expect(pick).toHaveAttribute('aria-pressed', 'true');
    const drill = runDrill(result.event, result.plan, { disruption: 'heavy_rain' }, TODAY);

    expect(screen.getByRole('heading', { level: 3, name: drill.title })).toBeInTheDocument();
    for (const line of drill.cascade) expect(screen.getByText(line)).toBeInTheDocument();
    const steps = screen.getByRole('heading', {
      name: /recover in three steps/,
    }).nextElementSibling;
    expect(steps?.tagName).toBe('OL');
    expect([...(steps?.children ?? [])].map((step) => step.textContent)).toEqual(drill.recovery);

    for (const message of drill.messages) {
      const link = screen.getByRole('link', {
        name: `Send on WhatsApp (the message for ${message.to}, opens in a new tab)`,
      });
      expect(link).toHaveAttribute(
        'href',
        `https://wa.me/?text=${encodeURIComponent(message.text)}`,
      );
    }
    const [first] = drill.messages;
    if (first === undefined) throw new Error('a drill always has messages');
    await user.click(screen.getByRole('button', { name: `Copy the message for ${first.to}` }));
    expect(await navigator.clipboard.readText()).toBe(first.text);
    expect(onNotice).toHaveBeenCalledWith(`Copied the message for ${first.to}.`);
  });

  it('reruns with the minutes typed and refuses a figure it cannot read', async () => {
    const result = resultOf();
    const { user } = show(DrillTab, result);
    await user.click(screen.getByRole('button', { name: DISRUPTION_LABELS.power_cut }));
    const field = screen.getByRole('textbox', { name: DRILL_FIGURE_LABELS.power_cut });
    expect(field).toHaveValue(String(DEFAULT_DELAY.power_cut));
    await user.clear(field);
    await user.type(field, '45');
    await user.click(screen.getByRole('button', { name: 'Run the drill again' }));
    const longer = runDrill(
      result.event,
      result.plan,
      { disruption: 'power_cut', delayMinutes: 45 },
      TODAY,
    );
    expect(screen.getByRole('heading', { level: 3, name: longer.title })).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, 'two hours{Enter}');
    expect(field).toHaveAccessibleDescription(expect.stringContaining('whole number of minutes'));
  });
});

describe('Budget risk', () => {
  it('shows the verdict, the odds, an attribute-drawn histogram with a text table, and drivers', () => {
    const result = resultOf();
    const { view } = show(BudgetRiskTab, result);
    const report = simulateBudget(
      result.event.budget,
      defaultAssumptions(result.event, result.plan),
    );
    expect(screen.getByText(report.verdict)).toBeInTheDocument();
    expect(screen.getByText(formatPercent(report.withinBudget))).toBeInTheDocument();
    const bars = [...view.container.querySelectorAll('rect.risk-bar')];
    expect(bars).toHaveLength(HISTOGRAM_BINS);
    for (const bar of bars) expect(Number(bar.getAttribute('height'))).toBeGreaterThanOrEqual(0);
    expect(view.container.querySelector('[style]')).toBeNull();
    const table = screen.getByRole('table', { name: 'Simulated totals by range' });
    expect(within(table).getAllByRole('row')).toHaveLength(HISTOGRAM_BINS + 1);
    expect(screen.getAllByText(/of the spread$/)).toHaveLength(report.drivers.length);
  });

  it('reruns on a new likely cost, flags an amount it cannot read and resets', async () => {
    const result = resultOf();
    const { user } = show(BudgetRiskTab, result);
    const base = defaultAssumptions(result.event, result.plan);
    const food = base.find((assumption) => assumption.category === 'food');
    if (food === undefined) throw new Error('food is always drawn');
    const field = screen.getByRole('textbox', {
      name: `Likely cost of ${food.label.toLowerCase()} (₹)`,
    });
    expect(field).toHaveValue(String(food.likely));
    await user.clear(field);
    await user.type(field, String(food.likely * 2));
    const doubled = base.map((a) => (a.id === food.id ? withLikely(a, food.likely * 2) : a));
    expect(
      screen.getByText(simulateBudget(result.event.budget, doubled).verdict),
    ).toBeInTheDocument();
    await user.type(field, 'x');
    expect(field).toHaveAccessibleDescription(LIKELY_COST_ERROR);
    await user.click(screen.getByRole('button', { name: 'Use the plan’s figures again' }));
    expect(field).toHaveValue(String(food.likely));
  });
});

describe('Reality check', () => {
  it('lists each permission with its sureness and a letter to copy or download', async () => {
    const result = resultOf();
    const { onNotice, user, view } = show(RealityTab, result);
    const check = realityCheck(result.event, TODAY, result.plan);
    expect(screen.getByText(check.notice)).toBeInTheDocument();
    for (const { title } of check.requirements) expect(screen.getByText(title)).toBeInTheDocument();
    const verified = check.requirements.filter((r) => r.status === 'verified');
    expect(screen.getAllByText('Verified: the rules say so')).toHaveLength(verified.length);

    const [first] = check.requirements;
    if (first === undefined) throw new Error('an outdoor fest of 300 needs permissions');
    const letter = permissionLetter(result.event, first.id, {}, result.plan);
    const card = screen.getByText(first.title).closest('li');
    if (card === null) throw new Error('each permission is a card');
    expect(card.querySelector('details[open]')).toBeNull();
    await user.click(within(card).getByText('Draft letter for this permission'));
    expect(card.querySelector('pre')?.textContent).toBe(letter);
    const what = `the letter for ${first.title.toLowerCase()}`;
    await user.click(screen.getByRole('button', { name: `Copy ${what}` }));
    expect(await navigator.clipboard.readText()).toBe(letter);

    const names: string[] = [];
    Object.assign(URL, { createObjectURL: () => 'blob:letter', revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    await user.click(screen.getByRole('button', { name: `Download ${what}` }));
    expect(names).toEqual([`${PRODUCT.slug}-${first.id.replaceAll('_', '-')}-letter.txt`]);
    expect(onNotice).toHaveBeenCalledWith(`Downloaded ${what} as a text file.`);
    expect(view.container.querySelectorAll('details[open]')).toHaveLength(1);
  });

  it('names the big days on and near the date, as the calendar has them', () => {
    const festival = calendarOverlapping(addDaysIso(TODAY, 1), addDaysIso(TODAY, 365)).find(
      (entry) => entry.kind === 'festival',
    );
    const result = resultOf(festival === undefined ? {} : { date: festival.start });
    show(RealityTab, result);
    const check = realityCheck(result.event, TODAY, result.plan);
    for (const entry of [...check.conflicts, ...check.nearby]) {
      expect(screen.getAllByText(entry.impact).length).toBeGreaterThan(0);
    }
    if (festival !== undefined) expect(check.conflicts).toContainEqual(festival);
  });
});
