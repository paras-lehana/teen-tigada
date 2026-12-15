/**
 * The planner's session: the team's run and the form's values, kept above the routes.
 *
 * Responsibility: hold one `useTrio` run, the hand edits on its plan (apply, undo, locks) and
 * what the reader typed for the whole visit, so going to the About page and back keeps the form,
 * the transcript and the plan (and a run in progress finishes meanwhile). `state.result` is the
 * plan as edited, so every reader (the plan, the toolkit, the assistant, the tour) sees the same
 * one. Every plan is saved under an ID as it changes (src/web/plans), and the last one is also kept
 * on this device (saved-plan.ts), so a later visit can open it.
 * Boundary: state only; App.tsx mounts the provider around the routes and PlannerJob reads it.
 */
import {
  type Dispatch,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { indiaToday } from '../lib/india-time.js';
import { planApi } from '../plans/plan-api.js';
import { resultOfSaved } from '../plans/opened-plan.js';
import { type SavedCopy, usePlanSync } from '../plans/use-plan-sync.js';
import { EMPTY_FORM, type FormValues } from './form/form-model.js';
import { savePlan } from './saved-plan.js';
import { type PlanEdits, usePlanEdits } from './use-plan-edits.js';
import { type TrioController, useTrio } from './use-trio.js';

export interface PlannerSession extends TrioController, Omit<PlanEdits, 'result'> {
  /** What the reader has typed into the event form. */
  readonly values: FormValues;
  readonly setValues: Dispatch<SetStateAction<FormValues>>;
  /** The plan's copy on our server: its ID, whether it is saved, and how to delete it. */
  readonly saved: SavedCopy;
  /** Opens a saved plan by its ID; returns why it could not, in words. */
  readonly openById: (planId: string) => Promise<string | undefined>;
}

const PlannerSessionContext = createContext<PlannerSession | null>(null);

export interface PlannerSessionProviderProps {
  readonly children: ReactNode;
}

export function PlannerSessionProvider({ children }: PlannerSessionProviderProps): ReactElement {
  const { state: runState, run, retry, open } = useTrio();
  const edits = usePlanEdits(runState.result);
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const { result } = edits;
  const state = useMemo(() => ({ ...runState, result }), [runState, result]);
  const saved = usePlanSync(runState.result, edits);
  const { id, rev } = saved;
  const { locks } = edits;
  useEffect(() => {
    if (result === undefined) return;
    const known = id !== undefined && rev !== undefined;
    savePlan(result, known ? { id, rev, locks: [...locks] } : undefined);
  }, [result, id, rev, locks]);
  const openById = useCallback(
    async (planId: string): Promise<string | undefined> => {
      const read = await planApi.read(planId);
      if (!read.ok) return read.error.message;
      open(resultOfSaved(read.value, indiaToday()));
      return undefined;
    },
    [open],
  );
  const session = useMemo(
    () => ({ state, run, retry, open, openById, saved, values, setValues, ...edits }),
    [state, run, retry, open, openById, saved, values, edits],
  );
  return (
    <PlannerSessionContext.Provider value={session}>{children}</PlannerSessionContext.Provider>
  );
}

/**
 * The visit's planner session.
 * @example
 * const { state, run, values } = usePlannerSession();
 */
export function usePlannerSession(): PlannerSession {
  const session = useContext(PlannerSessionContext);
  if (session === null) {
    throw new Error('usePlannerSession needs a PlannerSessionProvider above it (App.tsx).');
  }
  return session;
}

/**
 * The session when the provider is above, else null: parts that also render on their own (the
 * plan view in tests) offer editing only inside the app.
 * @example
 * const session = useOptionalPlannerSession(); // null outside the provider
 */
export function useOptionalPlannerSession(): PlannerSession | null {
  return useContext(PlannerSessionContext);
}
