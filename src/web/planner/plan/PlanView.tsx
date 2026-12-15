/**
 * The finished plan: facts, actions, then Schedule, Budget split, Checklist and Checked.
 *
 * Responsibility: show the Workhorse's final plan and the Devil's Advocate's last verdict in four
 * labelled sections, and move focus to the plan heading when a new plan arrives, so keyboard and
 * screen-reader users land on it. Sections come in pairs that sit side by side on a wide plan
 * (plan.css). Boundary: composition only; each section is its own component, every number
 * comes from plan-view-model.ts and the verdict's words from labels.ts.
 */
import { type ReactElement, useEffect, useId, useRef } from 'react';
import { countOf, formatInr } from '../../../core/format.js';
import { Card } from '../../components/Card.js';
import { formatDay } from '../../lib/day-format.js';
import { ELEMENT_IDS } from '../../lib/element-ids.js';
import { EVENT_TYPE_LABELS, STANDING_WORDS, VENUE_LABELS } from '../labels.js';
import type { TrioResult } from '../orchestrate.js';
import { BudgetSplit } from './BudgetSplit.js';
import { useBudgetEditing } from './budget-editing.js';
import { EditNote } from './EditNote.js';
import { useOptionalPlannerSession } from '../planner-session.js';
import { CheckedSection } from './CheckedSection.js';
import { ChecklistSection } from './ChecklistSection.js';
import { PlanActions } from './PlanActions.js';
import { PlanIdBar } from '../../plans/PlanIdBar.js';
import { planStanding } from './plan-view-model.js';
import { ScheduleTable } from './ScheduleTable.js';
import { tourTarget } from '../../tour/tour-targets.js';

export interface PlanViewProps {
  readonly result: TrioResult;
  readonly onNotice: (words: string) => void;
}

export function PlanView({ result, onNotice }: PlanViewProps): ReactElement {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const { event, plan, review, today } = result;
  const standing = planStanding(review);
  const session = useOptionalPlannerSession();
  const editing = useBudgetEditing(result);
  const lastEdit = session?.lastEdit;

  const facts = [
    EVENT_TYPE_LABELS[event.eventType],
    formatDay(event.date),
    VENUE_LABELS[event.venue],
    countOf(event.guests, 'guest'),
    formatInr(event.budget),
  ].join(' · ');

  // A new plan comes to the top of the screen and takes focus once, when it appears; an edit keeps
  // both where the reader is.
  useEffect(() => {
    heading.current?.closest('header')?.scrollIntoView({ block: 'start' });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <article className="plan stack result" aria-labelledby={headingId} {...tourTarget('plan')}>
      <header className="plan__head" id={ELEMENT_IDS.planOverview}>
        <h2 id={headingId} ref={heading} tabIndex={-1}>
          Your event plan
        </h2>
        <p className="plan__facts">{facts}</p>
        <p className={`verdict-line verdict-line--${standing}`}>{STANDING_WORDS[standing].line}</p>
        {session === null || lastEdit === undefined ? null : (
          <EditNote edit={lastEdit} onUndo={session.undo} />
        )}
      </header>
      <PlanIdBar headingLevel={3} onNotice={onNotice} />
      <PlanActions result={result} onNotice={onNotice} />
      <div className="plan__pair">
        <Card id={ELEMENT_IDS.planSchedule} title="Schedule" headingLevel={3}>
          <ScheduleTable plan={plan} />
        </Card>
        <Card id={ELEMENT_IDS.planBudget} title="Budget split" headingLevel={3}>
          <BudgetSplit event={event} plan={plan} {...(editing === undefined ? {} : { editing })} />
        </Card>
      </div>
      <div className="plan__pair">
        <Card id={ELEMENT_IDS.planChecklist} title="Checklist" headingLevel={3}>
          <ChecklistSection event={event} plan={plan} today={today} />
        </Card>
        <Card id={ELEMENT_IDS.planChecked} title="Checked" headingLevel={3}>
          <CheckedSection review={review} />
        </Card>
      </div>
    </article>
  );
}
