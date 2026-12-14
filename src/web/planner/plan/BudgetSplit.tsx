/**
 * The budget split: one stacked bar of every share, each line with its rupees, its share and a
 * bar, then the total per guest; inside the app, locks and "Change amounts".
 *
 * Responsibility: show where the money goes in words and numbers first (amount and percentage),
 * with the bars as SVG `<rect x width>` attributes as the quick-read extra (decorative, hidden from
 * screen readers), never an inline style. Each category keeps one colour (plan-budget.css). With
 * editing (the app's session), every line can be locked, and "Change amounts" turns the amounts
 * into fields: a change is shared by the unlocked lines and checked again by the rules.
 * Boundary: display only; the arithmetic is core's (plan-view-model.ts, tools/edits) and the edit
 * itself budget-editing.ts's.
 */
import { type ReactElement, useState } from 'react';
import { formatInr, roundTo } from '../../../core/format.js';
import type { EventDetails, EventPlan } from '../../../core/schemas/index.js';
import { BAR_SCALE, BudgetLineRow } from './BudgetLineRow.js';
import type { BudgetEditing } from './budget-editing.js';
import { type BudgetShare, budgetSummary } from './plan-view-model.js';

const STACK_HEIGHT = 14;

/** Every line's share side by side on one bar, in the list's order and colours. */
function StackBar({ lines }: { readonly lines: readonly BudgetShare[] }): ReactElement {
  return (
    <svg
      className="stack-bar"
      viewBox={`0 0 ${String(BAR_SCALE)} ${String(STACK_HEIGHT)}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="bar__track" x="0" y="0" width={BAR_SCALE} height={STACK_HEIGHT} />
      {lines.map(({ line, share, offset }) => (
        <rect
          key={line.category}
          className={`stack-bar__seg budget-color--${line.category}`}
          x={roundTo(offset * BAR_SCALE, 2)}
          y="0"
          width={roundTo(share * BAR_SCALE, 2)}
          height={STACK_HEIGHT}
        />
      ))}
    </svg>
  );
}

export interface BudgetSplitProps {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  /** Present inside the app: locks and amounts can be changed. */
  readonly editing?: BudgetEditing;
}

export function BudgetSplit({ event, plan, editing }: BudgetSplitProps): ReactElement {
  const { lines, total, perGuest } = budgetSummary(plan, event.guests);
  const [editMode, setEditMode] = useState(false);
  return (
    <div className="stack">
      {editing === undefined ? null : (
        <div className="budget__tools">
          <button
            type="button"
            className="button button--secondary budget__edit"
            aria-pressed={editMode}
            onClick={() => {
              setEditMode((was) => !was);
            }}
          >
            Change amounts
          </button>
          <p className="budget__hint">
            Lock the lines you have booked or paid. A change is shared by the unlocked lines, the
            total stays {formatInr(event.budget)}, and the 13 rules check it again.
          </p>
        </div>
      )}
      <StackBar lines={lines} />
      <ul className="budget plain-list" role="list">
        {lines.map(({ line, share }) => (
          <BudgetLineRow
            key={line.category}
            line={line}
            share={share}
            editing={editing}
            editMode={editMode}
          />
        ))}
      </ul>
      <p className="budget__total">
        <strong>Total planned {formatInr(total)}</strong> of your {formatInr(event.budget)} budget ·{' '}
        {formatInr(perGuest)} per guest
      </p>
    </div>
  );
}
