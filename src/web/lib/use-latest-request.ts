/**
 * One request at a time: a new request aborts the one before it, an answer to an aborted request
 * is dropped, and unmounting aborts whatever is still out.
 *
 * Responsibility: the abort-the-stale rule for every hook or page that calls the server, written
 * once. Boundary: the caller decides when a request starts and what its answer does.
 */
import { useCallback, useEffect, useRef } from 'react';

/** Starts a request; its answer reaches `done` unless a newer request or unmounting aborted it. */
export type RunLatest = <T>(
  start: (signal: AbortSignal) => Promise<T>,
  done: (value: T) => void,
) => void;

/**
 * The run function for a component's latest request. It keeps its identity across renders, so
 * an effect may list it as a dependency.
 * @example
 * const run = useLatestRequest();
 * run((signal) => fetchHealth(signal), (result) => setHealth(result));
 */
export function useLatestRequest(): RunLatest {
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  return useCallback<RunLatest>((start, done) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    void start(controller.signal).then((value) => {
      if (!controller.signal.aborted) done(value);
    });
  }, []);
}
