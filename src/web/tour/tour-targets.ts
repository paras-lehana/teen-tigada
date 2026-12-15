/**
 * The parts of the page the demo tour points at.
 *
 * Responsibility: one name per part, written on the part as `data-tour="<name>"` by the
 * component that renders it, so the tour finds it without depending on class names or layout.
 * Boundary: names only; the steps that use them are tour-steps.ts.
 */
export const TOUR_TARGETS = [
  'hero',
  'how',
  'form',
  'team',
  'rules',
  'shield',
  'assistant',
  'theme',
  'plan',
  'menu',
  'toolkit',
] as const;
export type TourTarget = (typeof TOUR_TARGETS)[number];

/** The attribute a component spreads on the part it renders. */
export interface TourTargetAttribute {
  readonly 'data-tour': TourTarget;
}

/**
 * The attribute that marks a part for the tour.
 * @example
 * <section {...tourTarget('hero')}>…</section>
 */
export function tourTarget(target: TourTarget): TourTargetAttribute {
  return { 'data-tour': target };
}

/**
 * The marked part, or null when it is not on the page (a plan not made yet, another route).
 * @example
 * findTourTarget('toolkit'); // the toolkit section under a finished plan
 */
export function findTourTarget(target: TourTarget): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
}
