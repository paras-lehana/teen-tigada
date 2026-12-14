/**
 * Whether the reader asked for less motion.
 *
 * Responsibility: the one place the web reads `prefers-reduced-motion`, so smooth scrolling and
 * the busy words stay still for readers who turned motion off. Boundary: reads the media query
 * only; CSS handles its own animations with the same query.
 */
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * True when the device asks for reduced motion (false where matchMedia is missing).
 * @example
 * element.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
 */
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}
