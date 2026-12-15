/**
 * Going to one place of the plan: scroll to it, open its tool, and put focus there.
 *
 * Responsibility: carry out a menu link's hash on the home page. A tool opens its toolkit tab, the
 * guest QR opens the Event kit first, and any other part is scrolled to; focus follows, so a
 * keyboard or screen-reader user continues from there (WCAG 2.4.3). A part whose code is still
 * loading is waited for, briefly. Boundary: DOM effects only; the places are places.ts's.
 */
import { openToolkitTab } from '../assistant/page-actions.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { toolOfPlace } from './places.js';

/** The toolkit's code arrives in well under this; after it the page stays where it is. */
const WAIT_MS = 4_000;
const RETRY_MS = 80;
const OPEN_TAB = `#toolkit [role="tab"][aria-selected="true"]`;

/** Calls `act` with the first match of `selector`, now or once it is on the page. */
function whenPresent(selector: string, act: (element: HTMLElement) => void): () => void {
  const giveUpAt = Date.now() + WAIT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = (): void => {
    const element = document.querySelector<HTMLElement>(selector);
    if (element !== null) act(element);
    else if (Date.now() < giveUpAt) timer = setTimeout(look, RETRY_MS);
  };
  timer = setTimeout(look, 0);
  return () => clearTimeout(timer);
}

/** Scrolls to the part and focuses its heading (or the part itself). */
function arriveAt(part: HTMLElement): void {
  const target = part.querySelector<HTMLElement>('h2, h3') ?? part;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  part.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
}

/**
 * Carries out a place's hash; returns a function that stops waiting for a part still loading.
 * @example
 * const stop = goToPlace('tool-drill'); // the Plan B drill tab opens and takes focus
 */
export function goToPlace(id: string): () => void {
  const tool = toolOfPlace(id);
  if (tool !== undefined) {
    openToolkitTab(tool);
    return whenPresent(OPEN_TAB, (tab) => {
      openToolkitTab(tool);
      tab.focus({ preventScroll: true });
    });
  }
  if (id === ELEMENT_IDS.guestQr) openToolkitTab('event_kit');
  return whenPresent(`#${CSS.escape(id)}`, arriveAt);
}
