/**
 * What the budget split needs to be edited by hand: the locks, a lock switch, and setting one
 * line's amount.
 *
 * Responsibility: turn one typed amount into a checked edit (core's editLine: the other unlocked
 * lines absorb the difference, the rules run again with no AI call) and apply it to the page's
 * plan with a label for the "what changed" note; a refused edit comes back as words for the field.
 * Boundary: no markup; the session holds the edits (use-plan-edits.ts), the row shows them.
 */
import { useMemo } from 'react';
import { formatInr } from '../../../core/format.js';
import type { BudgetCategory } from '../../../core/schemas/index.js';
import { type BudgetLocks, lineLabel } from '../../../core/tools/edits/budget-edit.js';
import { editLine } from '../../../core/tools/edits/plan-edit.js';
import type { TrioResult } from '../orchestrate.js';
import { useOptionalPlannerSession } from '../planner-session.js';

export interface BudgetEditing {
  readonly locks: BudgetLocks;
  readonly toggleLock: (category: BudgetCategory) => void;
  /** Sets one line; returns why it was refused, or undefined when it was applied. */
  readonly setAmount: (category: BudgetCategory, amount: number) => string | undefined;
}

/**
 * Editing for `result` when the plan sits in the app's session; undefined on its own.
 * @example
 * const editing = useBudgetEditing(result); // editing?.setAmount('venue', 4000)
 */
export function useBudgetEditing(result: TrioResult): BudgetEditing | undefined {
  const session = useOptionalPlannerSession();
  return useMemo(() => {
    if (session === null) return undefined;
    const { locks, toggleLock, applyEdit } = session;
    const setAmount = (category: BudgetCategory, amount: number): string | undefined => {
      const { event, plan, review, today } = result;
      const edited = editLine(event, plan, review, { category, amount }, { locks, today });
      if (!edited.ok) return edited.error;
      applyEdit({
        event,
        plan: edited.value.plan,
        label: `${lineLabel(category)} set to ${formatInr(amount)}`,
      });
      return undefined;
    };
    return { locks, toggleLock, setAmount };
  }, [session, result]);
}
