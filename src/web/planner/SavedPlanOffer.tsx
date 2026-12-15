/**
 * "Your last plan is on this device": one line above the planner for a returning visitor.
 *
 * Responsibility: name the saved plan (kind of event and day), open it as the page's plan, or
 * forget it. Boundary: shown by PlannerJob only while there is no plan and no run; reading and
 * forgetting are saved-plan.ts's.
 */
import { type ReactElement, useState } from 'react';
import { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';
import { indianDate } from '../../core/tools/plan-words.js';
import { Button } from '../components/Button.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from './orchestrate.js';
import { forgetPlan, savedPlan } from './saved-plan.js';

export interface SavedPlanOfferProps {
  readonly onOpen: (result: TrioResult) => void;
}

export function SavedPlanOffer({ onOpen }: SavedPlanOfferProps): ReactElement | null {
  const [saved, setSaved] = useState(() => savedPlan(indiaToday()));
  if (saved === undefined) return null;
  const { event } = saved;
  return (
    <div className="saved-plan no-print">
      <p>
        Your last plan is on this device:{' '}
        <strong>
          {EVENT_TYPE_LABELS[event.eventType]}, {indianDate(event.date)}
        </strong>
      </p>
      <div className="button-row">
        <Button variant="primary" onClick={() => onOpen(saved)}>
          Open my last plan
        </Button>
        <Button
          onClick={() => {
            forgetPlan();
            setSaved(undefined);
          }}
        >
          Forget it
        </Button>
      </div>
    </div>
  );
}
