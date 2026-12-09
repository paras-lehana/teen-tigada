/**
 * The budget split: one stacked bar of every share, each line with its rupees, its share and a
 * bar, then the total per guest.
 *
 * Responsibility: show where the money goes in words and numbers first (amount and percentage),
 * with the bars as SVG `<rect x width>` attributes as the quick-read extra (decorative, hidden from
 * screen readers), never an inline style. Each category keeps one colour (plan.css). Boundary: display only; the arithmetic is plan-math.ts's and the rounding is core's
 * format.ts.
 */
import type { ReactElement } from 'react';
import { formatInr, formatPercent, roundTo } from '../../../core/format.js';
import type { EventDetails, EventPlan } from '../../../core/schemas/index.js';
import { BUDGET_LINE_NAMES } from '../labels.js';
import { type BudgetShare, budgetSummary } from './plan-math.js';

/** The bar is drawn on a 0 to 100 scale, so a share's width is its percentage. */
const BAR_SCALE = 100;
const BAR_HEIGHT = 6;
const STACK_HEIGHT = 14;

function ShareBar({ share }: { readonly share: number }): ReactElement {
  return (
    <svg
      className="bar"
      viewBox={`0 0 ${String(BAR_SCALE)} ${String(BAR_HEIGHT)}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="bar__track" x="0" y="0" width={BAR_SCALE} height={BAR_HEIGHT} />
      <rect
        className="bar__fill"
        x="0"
        y="0"
        width={roundTo(share * BAR_SCALE, 1)}
        height={BAR_HEIGHT}
      />
    </svg>
  );
}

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
      {lines.map(({ line, share }, index) => (
        <rect
          key={line.category}
          className={`stack-bar__seg budget-color--${line.category}`}
          x={roundTo(
            lines.slice(0, index).reduce((sum, item) => sum + item.share, 0) * BAR_SCALE,
            2,
          )}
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
}

export function BudgetSplit({ event, plan }: BudgetSplitProps): ReactElement {
  const { lines, total, perGuest } = budgetSummary(plan, event.guests);
  return (
    <div className="stack">
      <StackBar lines={lines} />
      <ul className="budget plain-list" role="list">
        {lines.map(({ line, share }) => (
          <li key={line.category} className={`budget__line budget-color--${line.category}`}>
            <p className="budget__head">
              <span className="budget__name">{BUDGET_LINE_NAMES[line.category]}</span>
              <span className="budget__amount">
                {formatInr(line.amount)} · {formatPercent(share)}
              </span>
            </p>
            <ShareBar share={share} />
            <p className="budget__note">{line.note}</p>
          </li>
        ))}
      </ul>
      <p className="budget__total">
        <strong>Total planned {formatInr(total)}</strong> of your {formatInr(event.budget)} budget ·{' '}
        {formatInr(perGuest)} per guest
      </p>
    </div>
  );
}
