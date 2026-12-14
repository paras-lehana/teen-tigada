/**
 * Money that moves between budget lines, in rupees.
 *
 * Responsibility: one row per budget line that changed: its name, the old and new amount, and the
 * step in words ("up ₹6,000" or "down ₹6,000") beside a plus or minus icon, and the reason
 * when there is one. Boundary: display only; the amounts come from core (a drill's budget
 * moves, or the what-if plan before and after).
 */
import type { ReactElement } from 'react';
import { formatInr } from '../../../core/format.js';
import type { BudgetMove } from '../../../core/tools/drills/drills.js';
import { BUDGET_LINE_NAMES } from '../../planner/labels.js';
import { ToolIcon } from '../ToolIcon.js';

export interface MoneyMovesProps {
  readonly moves: readonly BudgetMove[];
}

export function MoneyMoves({ moves }: MoneyMovesProps): ReactElement {
  return (
    <ul className="money-moves plain-list" role="list">
      {moves.map((move, index) => {
        const up = move.to > move.from;
        return (
          <li key={`${move.category}:${String(index)}`} className="money-moves__row">
            <p className="money-moves__line">
              <strong>{BUDGET_LINE_NAMES[move.category]}</strong>{' '}
              <span className="money-moves__amounts">
                {formatInr(move.from)} → {formatInr(move.to)}
              </span>{' '}
              <span className="diff-tag">
                <ToolIcon name={up ? 'plus' : 'minus'} />
                {up ? 'up' : 'down'} {formatInr(Math.abs(move.to - move.from))}
              </span>
            </p>
            {move.note === '' ? null : <p className="money-moves__note">{move.note}</p>}
          </li>
        );
      })}
    </ul>
  );
}
