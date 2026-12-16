/**
 * What one what-if change did: the impact in words, the checks, the new schedule and budget.
 *
 * Responsibility: the engine's impact lines (the first one as the headline), the season's checks
 * and "Not changed" lines (WhatIfNotes), a status line that counts what the change brought in,
 * fixed and left open (words and icons), the event as it now stands, the schedule before and
 * after, and the budget lines that moved in rupees.
 * Boundary: display only; every figure comes from core's applyChange.
 */
import type { ReactElement } from 'react';
import { countOf, formatInr } from '../../../core/format.js';
import { amountsByCategory } from '../../../core/planner/plan-math.js';
import {
  BUDGET_CATEGORIES,
  type EventDetails,
  type EventPlan,
} from '../../../core/schemas/index.js';
import type { BudgetMove } from '../../../core/tools/drills/drills.js';
import type { ChangeImpact } from '../../../core/tools/what-if/what-if.js';
import { formatDay } from '../../lib/day-format.js';
import { EVENT_TYPE_LABELS, VENUE_LABELS } from '../../planner/labels.js';
import { ToolIcon } from '../ToolIcon.js';
import { MoneyMoves } from './MoneyMoves.js';
import { ScheduleDiff } from './ScheduleDiff.js';
import { WhatIfNotes } from './WhatIfNotes.js';

/** Every budget line whose rupees differ between the two plans. */
function budgetMoves(before: EventPlan, after: EventPlan): BudgetMove[] {
  const old = amountsByCategory(before.budget);
  const now = amountsByCategory(after.budget);
  return BUDGET_CATEGORIES.filter((category) => old[category] !== now[category]).map(
    (category) => ({ category, from: old[category], to: now[category], note: '' }),
  );
}

function eventFacts(event: EventDetails): string {
  return [
    EVENT_TYPE_LABELS[event.eventType],
    formatDay(event.date),
    VENUE_LABELS[event.venue],
    countOf(event.guests, 'guest'),
    `${formatInr(event.budget)} budget`,
  ].join(' · ');
}

function sameSchedule(before: EventPlan, after: EventPlan): boolean {
  return JSON.stringify(before.schedule) === JSON.stringify(after.schedule);
}

export interface WhatIfResultProps {
  readonly impact: ChangeImpact;
  /** The plan before the change. */
  readonly plan: EventPlan;
  /** The season's checks and what the plan cannot hold, from core's report. */
  readonly notes?: readonly string[];
}

export function WhatIfResult({ impact, plan, notes = [] }: WhatIfResultProps): ReactElement {
  const [headline = '', ...details] = impact.lines;
  const moves = budgetMoves(plan, impact.plan);
  const clear = impact.after.length === 0;
  return (
    <div className="what-if__result stack">
      <h3>What this changes</h3>
      <p className="what-if__headline">{headline}</p>
      {details.length === 0 ? null : (
        <ul className="tool-lines">
          {details.map((line, index) => (
            <li key={`${String(index)}:${line}`}>{line}</li>
          ))}
        </ul>
      )}
      <WhatIfNotes notes={notes} level={4} />
      <p className={`tool-status tool-status--${clear ? 'ok' : 'warn'}`}>
        <ToolIcon name={clear ? 'check' : 'alert'} />
        Rules check after the change: {impact.added.length} new, {impact.resolved.length} fixed,{' '}
        {impact.after.length} open in all.
      </p>
      <p className="tool-facts">
        <strong>Now:</strong> {eventFacts(impact.event)}
      </p>
      <h4>Schedule</h4>
      {sameSchedule(plan, impact.plan) ? (
        <p>The schedule stays the same.</p>
      ) : (
        <ScheduleDiff before={plan.schedule} after={impact.plan.schedule} />
      )}
      <h4>Budget</h4>
      {moves.length === 0 ? <p>The budget split stays the same.</p> : <MoneyMoves moves={moves} />}
    </div>
  );
}
