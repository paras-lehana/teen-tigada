/**
 * One line of the budget split: its name, rupees and share, a slim bar, its note, and, inside the
 * app, a lock and (in "Change amounts" mode) its amount as a field.
 *
 * Responsibility: a locked line says so in words ("Locked" under its name) as well as with the
 * padlock; the lock is a toggle button named "Lock <line>" with aria-pressed; the bar is SVG
 * attributes (decorative), never an inline style. Boundary: one row; the split lays rows out,
 * budget-editing.ts edits.
 */
import type { ReactElement } from 'react';
import { formatInr, formatPercent, roundTo } from '../../../core/format.js';
import type { BudgetLine } from '../../../core/schemas/index.js';
import { BUDGET_LINE_NAMES } from '../labels.js';
import { AmountField } from './AmountField.js';
import type { BudgetEditing } from './budget-editing.js';

/** The bar is drawn on a 0 to 100 scale, so a share's width is its percentage. */
export const BAR_SCALE = 100;
const BAR_HEIGHT = 6;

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

function LockButton(props: {
  readonly name: string;
  readonly locked: boolean;
  readonly onToggle: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      className="lock-toggle"
      aria-pressed={props.locked}
      onClick={props.onToggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d={props.locked ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V8a4 4 0 0 1 7.5-2'} />
      </svg>
      <span className="visually-hidden">{`Lock ${props.name}`}</span>
    </button>
  );
}

export interface BudgetLineRowProps {
  readonly line: BudgetLine;
  readonly share: number;
  readonly editing: BudgetEditing | undefined;
  readonly editMode: boolean;
}

export function BudgetLineRow({
  line,
  share,
  editing,
  editMode,
}: BudgetLineRowProps): ReactElement {
  const name = BUDGET_LINE_NAMES[line.category];
  const locked = editing?.locks.has(line.category) ?? false;
  return (
    <li
      className={`budget__line budget-color--${line.category}${locked ? ' budget__line--locked' : ''}`}
    >
      <div className="budget__head">
        <span className="budget__name">
          {name}
          {locked ? <span className="budget__locked">Locked</span> : null}
        </span>
        {editing !== undefined && editMode ? (
          <AmountField
            name={name}
            amount={line.amount}
            locked={locked}
            onSet={(amount) => editing.setAmount(line.category, amount)}
          />
        ) : (
          <span className="budget__amount">
            {formatInr(line.amount)} · {formatPercent(share)}
          </span>
        )}
        {editing === undefined ? null : (
          <LockButton
            name={name}
            locked={locked}
            onToggle={() => {
              editing.toggleLock(line.category);
            }}
          />
        )}
      </div>
      <ShareBar share={share} />
      <p className="budget__note">{line.note}</p>
    </li>
  );
}
