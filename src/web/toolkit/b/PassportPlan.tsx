/**
 * The plan inside a passport, as the verify page shows it: the schedule, the budget and what was
 * still open when it was issued.
 *
 * Responsibility: the schedule in time order with 12-hour times, each budget line in rupees with
 * its note and the total against the budget, and the open problems as the passport recorded them.
 * Boundary: display only; the order is the plan view's sortedSchedule, the words core's.
 */
import { type ReactElement, useId } from 'react';
import { formatInr } from '../../../core/format.js';
import { budgetTotal } from '../../../core/planner/plan-math.js';
import type { PassportData } from '../../../core/tools/passport.js';
import { clockWords } from '../../../core/tools/plan-words.js';
import { BUDGET_LINE_NAMES } from '../../planner/labels.js';
import { sortedSchedule } from '../../planner/plan/plan-view-model.js';

function PlanSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactElement;
}): ReactElement {
  const id = useId();
  return (
    <section className="passport-plan__part" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

export function PassportPlan({ data }: { readonly data: PassportData }): ReactElement {
  const { event, plan, open } = data;
  return (
    <div className="passport-plan">
      <PlanSection title="Schedule">
        <ul className="passport-list plain-list" role="list">
          {sortedSchedule(plan).map((item, index) => (
            <li key={`${item.start}:${String(index)}`} className="passport-list__row">
              <span className="time-chip">
                {clockWords(item.start)} to {clockWords(item.end)}
              </span>{' '}
              <strong>{item.title}</strong> · {item.owner}
            </li>
          ))}
        </ul>
      </PlanSection>
      <PlanSection title="Budget">
        <>
          <ul className="passport-list plain-list" role="list">
            {plan.budget.map((line) => (
              <li key={line.category} className="passport-list__row">
                <strong>{BUDGET_LINE_NAMES[line.category]}</strong> {formatInr(line.amount)} ·{' '}
                {line.note}
              </li>
            ))}
          </ul>
          <p>
            Total planned {formatInr(budgetTotal(plan.budget))} of a {formatInr(event.budget)}{' '}
            budget.
          </p>
        </>
      </PlanSection>
      <PlanSection title="Still open when it was issued">
        {open.length === 0 ? (
          <p>Nothing was left open.</p>
        ) : (
          <ul>
            {open.map((line, index) => (
              <li key={`${line}:${String(index)}`}>{line}</li>
            ))}
          </ul>
        )}
      </PlanSection>
    </div>
  );
}
