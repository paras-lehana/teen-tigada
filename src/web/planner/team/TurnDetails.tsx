/**
 * What a transcript turn opens up to show.
 *
 * Responsibility: a disclosure ("See the steps", "See what changed", "See the problems") with the
 * Mastermind's goal and steps, the Workhorse's counts and the problems it fixed, or the Advocate's
 * problems. A turn with nothing to open (an approval with no notes) shows no disclosure.
 * Boundary: display only; the content comes from transcript.ts.
 */
import type { ReactElement } from 'react';
import { AREA_LABELS } from '../labels.js';
import { IssueList } from '../IssueList.js';
import { type TurnDetails as Details, countOf } from '../turns.js';

export interface TurnDetailsProps {
  readonly details: Details;
}

export function TurnDetails({ details }: TurnDetailsProps): ReactElement | null {
  switch (details.kind) {
    case 'steps':
      return (
        <details className="why">
          <summary>See the steps</summary>
          <p>Goal: {details.goal}</p>
          <ol>
            {details.steps.map((step, index) => (
              <li key={`${step.id}:${String(index)}`}>
                <strong>{step.title}</strong> ({AREA_LABELS[step.area]}): {step.instructions}
              </li>
            ))}
          </ol>
        </details>
      );
    case 'plan':
      return (
        <details className="why">
          <summary>
            {details.fixed.length === 0 ? 'See what was drafted' : 'See what changed'}
          </summary>
          <p>
            {countOf(details.plan.schedule.length, 'schedule block')},{' '}
            {countOf(details.plan.budget.length, 'budget line')} and{' '}
            {countOf(details.plan.checklist.length, 'checklist task')}.
          </p>
          {details.fixed.length === 0 ? null : (
            <>
              <p>Problems it fixed:</p>
              <IssueList issues={details.fixed} />
            </>
          )}
        </details>
      );
    case 'review':
      return details.issues.length === 0 ? null : (
        <details className="why">
          <summary>See the problems</summary>
          <IssueList issues={details.issues} />
        </details>
      );
  }
}
