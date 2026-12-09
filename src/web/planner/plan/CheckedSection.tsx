/**
 * "Verified by the Devil's Advocate": how the last review ended and what still needs the reader.
 *
 * Responsibility: say plainly whether the plan was approved, list "Needs your decision" (issues
 * only the reader can settle, with the advice to act on), the advice left on an approved plan
 * and, when the fix rounds ran out, the problems still open. Boundary: display only; the split of
 * issues is plan-view-model.ts's.
 */
import type { ReactElement } from 'react';
import type { Review } from '../../../core/schemas/index.js';
import { IssueList } from '../IssueList.js';
import { reviewBuckets } from './plan-view-model.js';

export interface CheckedSectionProps {
  readonly review: Review;
}

export function CheckedSection({ review }: CheckedSectionProps): ReactElement {
  const { needsYou, stillOpen, worthChecking } = reviewBuckets(review);
  const approved = review.verdict === 'approved';
  return (
    <div className="stack">
      <p className={approved ? 'verdict verdict--approved' : 'verdict verdict--open'}>
        <strong>{approved ? 'Approved' : 'Not fully approved'}</strong>
        {approved
          ? ': the Devil’s Advocate checked this plan and found nothing the team could still fix.'
          : ': the team could not settle everything, so the problems below are still open.'}
      </p>
      {needsYou.length === 0 ? null : (
        <div className="checked-group checked-group--decide">
          <h4 className="group-title">Needs your decision</h4>
          <p>Only you can change the budget, the date or the guest count. Here is what to do.</p>
          <IssueList issues={needsYou} />
        </div>
      )}
      {stillOpen.length === 0 ? null : (
        <div className="checked-group checked-group--open">
          <h4 className="group-title">Still open</h4>
          <IssueList issues={stillOpen} />
        </div>
      )}
      {worthChecking.length === 0 ? null : (
        <div className="checked-group checked-group--worth">
          <h4 className="group-title">Worth checking</h4>
          <p>Advice from the last review. It does not block the plan.</p>
          <IssueList issues={worthChecking} />
        </div>
      )}
      {needsYou.length === 0 && stillOpen.length === 0 && worthChecking.length === 0 ? (
        <p>No open problems. Every rule the code checks passed.</p>
      ) : null}
    </div>
  );
}
