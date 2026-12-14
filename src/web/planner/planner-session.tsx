/**
 * The planner's session: the team's run and the form's values, kept above the routes.
 *
 * Responsibility: hold one `useTrio` run, the hand edits on its plan (apply, undo, locks) and
 * what the reader typed for the whole visit, so going to the About page and back keeps the form,
 * the transcript and the plan (and a run in progress finishes meanwhile). `state.result` is the
 * plan as edited, so every reader (the plan, the toolkit, the assistant, the tour) sees the same
 * one. Boundary: state only; App.tsx mounts the provider around the routes and PlannerJob reads
 * it. Nothing is stored beyond the open tab.
 */
import {
  type Dispatch,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
  createContext,
  useContext,
  useMemo,
  useState,
} from 'react';
import { EMPTY_FORM, type FormValues } from './form/form-model.js';
import { type PlanEdits, usePlanEdits } from './use-plan-edits.js';
import { type TrioController, useTrio } from './use-trio.js';

export interface PlannerSession extends TrioController, Omit<PlanEdits, 'result'> {
  /** What the reader has typed into the event form. */
  readonly values: FormValues;
  readonly setValues: Dispatch<SetStateAction<FormValues>>;
}

const PlannerSessionContext = createContext<PlannerSession | null>(null);

export interface PlannerSessionProviderProps {
  readonly children: ReactNode;
}

export function PlannerSessionProvider({ children }: PlannerSessionProviderProps): ReactElement {
  const { state: runState, run, retry } = useTrio();
  const edits = usePlanEdits(runState.result);
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const { result } = edits;
  const state = useMemo(() => ({ ...runState, result }), [runState, result]);
  const session = useMemo(
    () => ({ state, run, retry, values, setValues, ...edits }),
    [state, run, retry, values, edits],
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
