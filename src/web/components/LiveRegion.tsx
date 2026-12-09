/**
 * The page's polite live region: one per page, for status announcements.
 *
 * Responsibility: announce progress and outcomes ("Your plan is ready.") to screen readers without
 * moving focus (WCAG 4.1.3). Boundary: it is in the page from the first render and only its text
 * changes, because screen readers ignore a region that arrives together with its text. Errors use
 * ErrorNotice (role="alert") instead.
 */
import type { ReactElement } from 'react';

export interface LiveRegionProps {
  readonly message: string;
}

export function LiveRegion({ message }: LiveRegionProps): ReactElement {
  return (
    <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </p>
  );
}
