/**
 * The page's plan and its saved copy, as React state.
 *
 * Responsibility: run one plan-sync for the visit, hand it every version of the plan, take a newer
 * version from WhatsApp or another device onto the page as an edit, and look for one every few
 * seconds while the page is visible and at once when the reader comes back to it. Boundary: the
 * order of saves and who wins is plan-sync.ts's; the edits are use-plan-edits.ts's.
 */
import { useEffect, useMemo, useState } from 'react';
import type { TrioResult } from '../planner/orchestrate.js';
import type { PlanEdits } from '../planner/use-plan-edits.js';
import { planApi } from './plan-api.js';
import { type SyncState, createPlanSync } from './plan-sync.js';

/** A change on WhatsApp shows on an open page within this time. */
export const LOOK_EVERY_MS = 12_000;

/** The saved copy of the page's plan. */
export interface SavedCopy extends SyncState {
  readonly retry: () => void;
  readonly remove: () => Promise<boolean>;
}

/**
 * Keeps the page's plan saved and up to date.
 * @example
 * const saved = usePlanSync(runState.result, edits);
 * saved.id; // 'TT-7K4M-92QX'
 */
export function usePlanSync(
  base: TrioResult | undefined,
  edits: Pick<PlanEdits, 'result' | 'locks' | 'applyEdit'>,
): SavedCopy {
  const { result, locks, applyEdit } = edits;
  const [state, setState] = useState<SyncState>({ status: 'off' });
  const [sync] = useState(() => createPlanSync(planApi));

  useEffect(
    () =>
      sync.connect({
        onState: setState,
        onRemote: ({ saved, label }) => {
          const { event, plan, locks: theirs } = saved.shared;
          applyEdit({ event, plan, label, locks: theirs });
        },
      }),
    [sync, applyEdit],
  );
  useEffect(() => {
    sync.follow(base, result, locks);
  }, [sync, base, result, locks]);

  const watching = state.status === 'saved';
  useEffect(() => {
    if (!watching) return undefined;
    const look = (): void => {
      if (document.visibilityState === 'visible') void sync.look();
    };
    const timer = setInterval(look, LOOK_EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [sync, watching]);

  return useMemo(() => ({ ...state, retry: sync.retry, remove: sync.remove }), [state, sync]);
}
