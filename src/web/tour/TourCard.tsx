/**
 * The tour's step card: where you are, what you are looking at, and Back, Next or Finish.
 *
 * Responsibility: a non-modal dialog named by its heading and described by its text, docked to
 * the top or the bottom of the screen away from the spotlight; the heading takes focus at every
 * step so a screen reader reads it; "End the tour" is always there and Escape does the same
 * (TourLayer.tsx). While a step waits for the plan, Next reads "Waiting for the plan…" and stays
 * focusable without moving on. Boundary: markup only; the tour's state is tour-context.tsx's.
 */
import { type ReactElement, type Ref, useId } from 'react';

export interface TourCardProps {
  readonly headingRef: Ref<HTMLHeadingElement>;
  /** 1-based. */
  readonly number: number;
  readonly total: number;
  readonly title: string;
  readonly body: string;
  readonly dock: 'top' | 'bottom';
  /** True while the step waits for the plan: Next does not move on. */
  readonly waiting: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onEnd: () => void;
}

const BAR_WIDTH = 100;

function nextWords(waiting: boolean, last: boolean): string {
  if (waiting) return 'Waiting for the plan…';
  return last ? 'Finish' : 'Next';
}

export function TourCard({
  headingRef,
  number,
  total,
  title,
  body,
  dock,
  waiting,
  onBack,
  onNext,
  onEnd,
}: TourCardProps): ReactElement {
  const titleId = useId();
  const bodyId = useId();
  const last = number === total;
  return (
    <div
      className={`tour-card tour-card--${dock}`}
      role="dialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
    >
      <div className="tour-card__top">
        <p className="tour-card__count">
          Demo tour · step {number} of {total}
        </p>
        <button type="button" className="tour-card__close" onClick={onEnd}>
          End the tour
        </button>
      </div>
      <svg className="tour-card__bar" viewBox={`0 0 ${String(BAR_WIDTH)} 4`} aria-hidden="true">
        <rect className="tour-card__track" width={BAR_WIDTH} height="4" rx="2" />
        <rect className="tour-card__fill" width={(BAR_WIDTH * number) / total} height="4" rx="2" />
      </svg>
      <h2 id={titleId} ref={headingRef} className="tour-card__title" tabIndex={-1}>
        {title}
      </h2>
      <p id={bodyId} className="tour-card__body">
        {body}
      </p>
      <div className="tour-card__actions">
        {number > 1 ? (
          <button type="button" className="button button--secondary" onClick={onBack}>
            Back
          </button>
        ) : null}
        <button
          type="button"
          className="button button--primary"
          aria-disabled={waiting ? true : undefined}
          onClick={last ? onEnd : onNext}
        >
          {nextWords(waiting, last)}
        </button>
      </div>
    </div>
  );
}
