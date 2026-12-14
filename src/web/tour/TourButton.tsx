/**
 * The header's "Demo tour" button, on every page.
 *
 * Responsibility: start the guided tour from its first step (from another page it goes home
 * first; pressed during a tour it starts over). A phone shows the play icon only; the button is
 * still named "Demo tour". Boundary: one button; the tour's state is tour-context.tsx's.
 */
import type { ReactElement } from 'react';
import { useTour } from './tour-context.js';
import { TOUR_LABEL } from './tour-steps.js';

export function TourButton(): ReactElement {
  const { start } = useTour();
  return (
    <button type="button" className="tour-button" onClick={start}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="9" />
        <path d="M10 8.5v7l6-3.5-6-3.5Z" />
      </svg>
      <span className="tour-button__word">{TOUR_LABEL}</span>
    </button>
  );
}
