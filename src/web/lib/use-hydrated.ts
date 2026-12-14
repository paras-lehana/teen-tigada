/**
 * Whether React has finished adopting a prerendered page.
 *
 * Responsibility: false while the server (the build's prerender) draws a page and while the
 * browser hydrates that markup, true from the next render on, and true at once for a page drawn
 * only in the browser. Anything that depends on the visitor or the day (today's date, a stored
 * choice, a started tour) must wait for true, or the hydrated page would keep the build's values.
 * Boundary: one hook; the prerender is vite.config.ts's, hydration main.tsx's.
 */
import { useSyncExternalStore } from 'react';

/** Nothing changes "being hydrated" once it is over, so there is nothing to subscribe to. */
function noSubscription(): () => void {
  return () => undefined;
}

/**
 * True once the page is the browser's own.
 * @example
 * const hydrated = useHydrated(); // min={hydrated ? today : undefined}
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
