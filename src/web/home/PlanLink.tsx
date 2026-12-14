/**
 * The home page's call to action: a link that takes the reader to the planner's first field.
 *
 * Responsibility: an ordinary in-page link (#plan), so it works before scripts run; with scripts
 * it scrolls the planner into view and focuses its first field, so typing can start at once
 * (WCAG 2.4.3). Boundary: it never fills or runs the form; the planner owns that.
 */
import type { MouseEvent, ReactElement } from 'react';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { SUBMIT_LABEL } from '../planner/labels.js';

/** The first thing to type into: the planner's first select, input or text box. */
const FIRST_FIELD = 'select, input, textarea';

/** Scroll the planner into view and focus its first field; false when there is no planner. */
export function jumpToPlanner(): boolean {
  const planner = document.getElementById(ELEMENT_IDS.planner);
  if (planner === null) return false;
  planner.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  planner.querySelector<HTMLElement>(FIRST_FIELD)?.focus({ preventScroll: true });
  return true;
}

export interface PlanLinkProps {
  /** "hero" sits on the page's paper; "band" sits on the marigold closing band. */
  readonly tone?: 'hero' | 'band';
}

export function PlanLink({ tone = 'hero' }: PlanLinkProps): ReactElement {
  function go(event: MouseEvent<HTMLAnchorElement>): void {
    if (jumpToPlanner()) event.preventDefault();
  }

  return (
    <a
      className={`button button--primary plan-link plan-link--${tone}`}
      href={`#${ELEMENT_IDS.planner}`}
      onClick={go}
    >
      {SUBMIT_LABEL}
      <svg className="plan-link__arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M5 12h13M13 6l6 6-6 6" />
      </svg>
    </a>
  );
}
