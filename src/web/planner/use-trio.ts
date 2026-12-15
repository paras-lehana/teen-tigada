/**
 * The team's state for one page: idle, running, done or failed, with the transcript so far.
 *
 * Responsibility: start a run for an event, keep the turns and the agent now working in state,
 * keep the turns when a call fails, retry the last event, and open a finished plan made earlier (a
 * saved one or the dashboard's sample) without a run. Boundary: one run at a time
 * (lib/use-latest-request.ts aborts the stale one, and unmounting aborts the live one); the
 * order of the calls and the fix rounds are orchestrate.ts's.
 */
import { useCallback, useRef, useState } from 'react';
import type { EventDetails } from '../../core/schemas/index.js';
import { indiaToday } from '../lib/india-time.js';
import { useLatestRequest } from '../lib/use-latest-request.js';
import { type Progress, type TrioResult, runTrio } from './orchestrate.js';

/** The run's latest report plus where the page stands. */
export interface TrioState extends Progress {
  readonly status: 'idle' | 'running' | 'done' | 'error';
}

export interface TrioController {
  readonly state: TrioState;
  readonly run: (event: EventDetails) => void;
  readonly retry: () => void;
  /** Shows a plan made earlier as this page's plan; there are no turns to show for it. */
  readonly open: (result: TrioResult) => void;
}

const IDLE: TrioState = {
  status: 'idle',
  turns: [],
  active: null,
  error: undefined,
  result: undefined,
};

function stateOf(progress: Progress): TrioState {
  if (progress.error !== undefined) return { ...progress, status: 'error' };
  return { ...progress, status: progress.result === undefined ? 'running' : 'done' };
}

function ignore(): void {
  // The run reports through its own callback; the promise only marks when it ends.
}

/**
 * The team's state and actions.
 * @example
 * const { state, run, retry, open } = useTrio();
 */
export function useTrio(): TrioController {
  const runLatest = useLatestRequest();
  const [state, setState] = useState<TrioState>(IDLE);
  const lastEvent = useRef<EventDetails | null>(null);

  const run = useCallback(
    (event: EventDetails) => {
      lastEvent.current = event;
      setState({ ...IDLE, status: 'running', active: 'mastermind' });
      const today = indiaToday();
      runLatest(
        (signal) =>
          runTrio({
            event,
            today,
            signal,
            report: (progress) => {
              setState(stateOf(progress));
            },
          }),
        ignore,
      );
    },
    [runLatest],
  );

  const retry = useCallback(() => {
    if (lastEvent.current !== null) run(lastEvent.current);
  }, [run]);

  const open = useCallback((result: TrioResult) => {
    lastEvent.current = result.event;
    setState({ ...IDLE, status: 'done', result });
  }, []);

  return { state, run, retry, open };
}
