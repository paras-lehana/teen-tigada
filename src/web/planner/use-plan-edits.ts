/**
 * Hand edits on top of the checked plan: apply, undo, and lock the lines already paid for.
 *
 * Responsibility: keep a stack of edited versions of the run's result (a budget line set by
 * hand, a what-if or a Plan B applied), each judged again by the rules with no AI call; one click
 * undoes the last; the locked budget lines travel with the plan so every edit, what-if and drill
 * leaves them alone. A new run starts clean. Boundary: state only; the arithmetic and the review
 * are core's (tools/edits), the screens are the plan view's and the toolkit's.
 */
import { useCallback, useMemo, useState } from 'react';
import type { BudgetCategory, EventDetails, EventPlan } from '../../core/schemas/index.js';
import type { BudgetLocks } from '../../core/tools/edits/budget-edit.js';
import { diffWords, reviewEdited } from '../../core/tools/edits/plan-edit.js';
import type { TrioResult } from './orchestrate.js';

/** An edit to apply: the new event and plan, and a short label ("Venue set to ₹4,000"). */
export interface EditRequest {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly label: string;
  /** The locks that came with it, when the edit was made somewhere else. */
  readonly locks?: readonly BudgetCategory[];
}

/** The last edit on the page, for its "what changed" note and Undo. */
export interface AppliedEdit {
  readonly label: string;
  readonly changes: readonly string[];
}

export interface PlanEdits {
  /** The run's result with the edits applied; undefined until a plan exists. */
  readonly result: TrioResult | undefined;
  readonly applyEdit: (edit: EditRequest) => void;
  readonly undo: () => void;
  readonly canUndo: boolean;
  readonly lastEdit: AppliedEdit | undefined;
  readonly locks: BudgetLocks;
  readonly toggleLock: (category: BudgetCategory) => void;
}

interface Version {
  readonly result: TrioResult;
  readonly edit: AppliedEdit;
}

interface EditState {
  /** The run these edits belong to; a new run's result makes them stale. */
  readonly base: TrioResult | undefined;
  readonly versions: readonly Version[];
  readonly locks: BudgetLocks;
}

const EMPTY_LOCKS: BudgetLocks = new Set();

/** No edits yet on `base`; a plan opened from its saved copy brings its locks. */
function freshFor(base: TrioResult | undefined): EditState {
  const locks = base?.saved?.locks ?? [];
  return { base, versions: [], locks: locks.length === 0 ? EMPTY_LOCKS : new Set(locks) };
}

/**
 * The edit layer over a run's result.
 * @example
 * const edits = usePlanEdits(state.result);
 * edits.applyEdit({ event, plan, label: 'Venue set to ₹4,000' });
 */
export function usePlanEdits(base: TrioResult | undefined): PlanEdits {
  const [stored, setStored] = useState<EditState>(() => freshFor(undefined));
  const current = useMemo(() => (stored.base === base ? stored : freshFor(base)), [stored, base]);
  const top = current.versions.at(-1);
  const result = top?.result ?? base;

  const applyEdit = useCallback(
    (edit: EditRequest) => {
      setStored((was) => {
        const live = was.base === base ? was : freshFor(base);
        const from = live.versions.at(-1)?.result ?? base;
        if (from === undefined) return live;
        const review = reviewEdited(edit.event, edit.plan, from.review, from.today);
        const next: TrioResult = { ...from, event: edit.event, plan: edit.plan, review };
        const changes = diffWords(from, next);
        const version = { result: next, edit: { label: edit.label, changes } };
        const locks = edit.locks === undefined ? live.locks : new Set(edit.locks);
        return { ...live, versions: [...live.versions, version], locks };
      });
    },
    [base],
  );

  const undo = useCallback(() => {
    setStored((was) =>
      was.base === base ? { ...was, versions: was.versions.slice(0, -1) } : freshFor(base),
    );
  }, [base]);

  const toggleLock = useCallback(
    (category: BudgetCategory) => {
      setStored((was) => {
        const live = was.base === base ? was : freshFor(base);
        const locks = new Set(live.locks);
        if (locks.has(category)) locks.delete(category);
        else locks.add(category);
        return { ...live, locks };
      });
    },
    [base],
  );

  return useMemo(
    () => ({
      result,
      applyEdit,
      undo,
      canUndo: current.versions.length > 0,
      lastEdit: top?.edit,
      locks: current.locks,
      toggleLock,
    }),
    [result, applyEdit, undo, current.versions.length, top, current.locks, toggleLock],
  );
}
