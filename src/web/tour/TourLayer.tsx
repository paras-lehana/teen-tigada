/**
 * The running tour: the spotlight and the step card over the live page.
 *
 * Responsibility: show the current step, or, for a step that needs the plan before it exists,
 * a waiting card on the team room that turns into the step by itself when the plan arrives (and
 * says so if the run stopped); carry out each step's action once per arrival (fill, run, open a
 * tab); move focus to the card's heading at every step; end on Escape. Boundary: composition;
 * the steps are tour-steps.ts, the actions tour-actions.ts, the state tour-context.tsx.
 */
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { usePlannerSession } from '../planner/planner-session.js';
import type { TrioState } from '../planner/use-trio.js';
import { TourCard } from './TourCard.js';
import { TourVeil } from './TourVeil.js';
import { runTourAction } from './tour-actions.js';
import { type TourControls, useTour } from './tour-context.js';
import {
  STOPPED_BODY,
  STOPPED_TITLE,
  TOUR_STEPS,
  type TourStep,
  WAITING_BODY,
  WAITING_TITLE,
} from './tour-steps.js';
import type { TourTarget } from './tour-targets.js';
import { type Spot, type Viewport, useSpotlight } from './use-spotlight.js';

interface Shown {
  readonly target: TourTarget;
  readonly title: string;
  readonly body: string;
  readonly dock?: 'top' | 'bottom';
}

/** Room the card needs beside the part, in CSS pixels, before a side counts as free. */
const FREE_SIDE = 220;

/**
 * Where the card docks: on the side with more free screen; when the part fills the screen, where
 * the step asks (the welcome step keeps the headline clear), else at the top, so a tall part's
 * first lines are covered rather than the content under them.
 */
export function dockFor(
  spot: Spot | null,
  view: Viewport,
  preferred?: 'top' | 'bottom',
): 'top' | 'bottom' {
  if (spot === null) return preferred ?? 'bottom';
  const above = spot.y;
  const below = view.height - spot.y - spot.height;
  if (Math.max(above, below) < FREE_SIDE) return preferred ?? 'top';
  return above > below ? 'top' : 'bottom';
}

function shownFor(
  step: TourStep,
  waiting: boolean,
  status: TrioState['status'],
  planned: boolean,
): Shown {
  if (waiting) {
    const stopped = status === 'error';
    return {
      target: 'team',
      title: stopped ? STOPPED_TITLE : WAITING_TITLE,
      body: stopped ? STOPPED_BODY : WAITING_BODY,
    };
  }
  const body = planned && step.bodyIfPlanned !== undefined ? step.bodyIfPlanned : step.body;
  return {
    target: step.target,
    title: step.title,
    body,
    ...(step.dock === undefined ? {} : { dock: step.dock }),
  };
}

interface ActiveTourProps {
  readonly index: number;
  readonly tour: TourControls;
}

function ActiveTour({ index, tour }: ActiveTourProps): ReactElement {
  const { state, setValues } = usePlannerSession();
  const hasPlan = state.result !== undefined;
  const [plannedAtStart] = useState(hasPlan);
  const step = TOUR_STEPS[index] ?? TOUR_STEPS[0];
  if (step === undefined) throw new Error('The tour has no steps.');
  const waiting = step.needsPlan === true && !hasPlan;
  const shown = shownFor(step, waiting, state.status, plannedAtStart);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const actedOn = useRef<number | null>(null);
  const { end } = tour;

  // Each step acts once on arrival; a step that needs the plan acts when the plan is there.
  // Declared before the spotlight, so its effect runs first: pressing "Plan my event" scrolls
  // to the planner, and the spotlight's scroll to the team room must come after it, not before.
  useEffect(() => {
    if (waiting || step.action === undefined || actedOn.current === index) return;
    actedOn.current = index;
    runTourAction(step.action, { setValues, status: state.status, hasPlan });
  }, [index, waiting, step, setValues, state.status, hasPlan]);

  const { spot, view } = useSpotlight(shown.target, `${String(index)}:${String(waiting)}`);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [index, waiting]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') end();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [end]);

  return (
    <>
      <TourVeil spot={spot} view={view} />
      <TourCard
        headingRef={headingRef}
        number={index + 1}
        total={TOUR_STEPS.length}
        title={shown.title}
        body={shown.body}
        dock={dockFor(spot, view, shown.dock)}
        waiting={waiting}
        onBack={tour.back}
        onNext={waiting ? () => undefined : tour.next}
        onEnd={end}
      />
    </>
  );
}

/** Nothing until the tour starts; then the spotlight and the card. */
export function TourLayer(): ReactElement | null {
  const tour = useTour();
  return tour.index === null ? null : <ActiveTour index={tour.index} tour={tour} />;
}
