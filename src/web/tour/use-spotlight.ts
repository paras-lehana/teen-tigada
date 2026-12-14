/**
 * Where the tour's spotlight goes: the marked part's box on screen, kept current.
 *
 * Responsibility: scroll the part into view once per step (to its top when it is taller than
 * most of the screen, else to the middle; no smooth scrolling under reduced motion), then measure
 * its box in viewport pixels with a little room around it, clipped to the screen, again on every
 * scroll and resize and every 400 ms (the team room grows while the agents work, a tab opens).
 * Boundary: measuring only; TourVeil.tsx draws the box with SVG attributes, never inline styles.
 */
import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion.js';
import { type TourTarget, findTourTarget } from './tour-targets.js';

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export interface SpotFrame {
  /** The part's box with room around it, or null when it is not on screen. */
  readonly spot: Spot | null;
  readonly view: Viewport;
}

/** Room around the part, in CSS pixels. */
const ROOM = 8;
const REMEASURE_MS = 400;
/** A part taller than this share of the screen is scrolled to its top, not its middle. */
const TALL_SHARE = 0.6;

function viewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight };
}

/**
 * The box to light up: the element's box plus ROOM, clipped to the screen; null off screen.
 * @example
 * spotOf(element, { width: 390, height: 844 }); // { x: 8, y: 120, width: 374, height: 300 }
 */
export function spotOf(element: HTMLElement | null, view: Viewport): Spot | null {
  if (element === null) return null;
  const box = element.getBoundingClientRect();
  const x = Math.max(box.left - ROOM, 0);
  const y = Math.max(box.top - ROOM, 0);
  const right = Math.min(box.right + ROOM, view.width);
  const bottom = Math.min(box.bottom + ROOM, view.height);
  if (right - x <= ROOM || bottom - y <= ROOM) return null;
  return { x, y, width: right - x, height: bottom - y };
}

function sameFrame(was: SpotFrame, spot: Spot | null, view: Viewport): boolean {
  const sameView = was.view.width === view.width && was.view.height === view.height;
  if (!sameView) return false;
  if (was.spot === null || spot === null) return was.spot === spot;
  return (
    was.spot.x === spot.x &&
    was.spot.y === spot.y &&
    was.spot.width === spot.width &&
    was.spot.height === spot.height
  );
}

/**
 * The spotlight for `target`, re-aimed whenever `stepKey` changes.
 * @example
 * const { spot, view } = useSpotlight('toolkit', '10:ready');
 */
export function useSpotlight(target: TourTarget, stepKey: string): SpotFrame {
  const [frame, setFrame] = useState<SpotFrame>(() => ({ spot: null, view: viewport() }));

  useEffect(() => {
    const element = findTourTarget(target);
    if (element !== null) {
      const tall = element.getBoundingClientRect().height > window.innerHeight * TALL_SHARE;
      element.scrollIntoView({
        block: tall ? 'start' : 'center',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
    const measure = (): void => {
      const view = viewport();
      const spot = spotOf(findTourTarget(target), view);
      setFrame((was) => (sameFrame(was, spot, view) ? was : { spot, view }));
    };
    const first = window.requestAnimationFrame(measure);
    const timer = window.setInterval(measure, REMEASURE_MS);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(first);
      window.clearInterval(timer);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [target, stepKey]);

  return frame;
}
