/**
 * A visible, accessible busy state.
 *
 * Responsibility: a spinner (decorative) and words saying what is happening, inside a region
 * marked aria-busy; optionally, once the wait passes SLOW_AFTER_MS, a polite hint saying what
 * happens if the model stays slow. Boundary: by default the label does not announce itself,
 * because the page's one LiveRegion says "Working…"; `announce` makes it a status for places with
 * no live region of their own (the Suspense fallback while a lazy page loads).
 */
import { type ReactElement, useEffect, useState } from 'react';

/**
 * A free-tier model usually answers in under 8 s; past that the wait feels broken unless the page
 * says what is going on, so the hint appears.
 */
export const SLOW_AFTER_MS = 8_000;

export interface LoadingStateProps {
  readonly label: string;
  readonly announce?: boolean;
  /** Shown and announced once the wait passes SLOW_AFTER_MS (none when absent). */
  readonly slowHint?: string;
}

export function LoadingState({
  label,
  announce = false,
  slowHint,
}: LoadingStateProps): ReactElement {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (slowHint === undefined) return undefined;
    const timer = setTimeout(() => {
      setSlow(true);
    }, SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [slowHint]);
  return (
    <div aria-busy="true">
      <p className="loading-state" role={announce ? 'status' : undefined}>
        <span className="spinner" aria-hidden="true" />
        <span>{label}</span>
      </p>
      {slowHint === undefined ? null : (
        // Present from the start and filled later, so screen readers announce the change.
        <p className="loading-hint" aria-live="polite">
          {slow ? slowHint : ''}
        </p>
      )}
    </div>
  );
}
