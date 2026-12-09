/**
 * The home page: the planner itself.
 *
 * Responsibility: the page's h1 (the one job), a one-line explainer of the three agents, and the
 * planner. Boundary: the planner owns the form, the team room and the plan; this file adds no
 * state of its own.
 */
import type { ReactElement } from 'react';
import { usePageTitle } from '../lib/use-page-title.js';
import { PlannerJob } from '../planner/PlannerJob.js';

export function HomePage(): ReactElement {
  usePageTitle('Plan your event');
  return (
    <div className="stack">
      <h1>Plan your event with a team of three AI agents that check each other</h1>
      <p className="lead">
        The Mastermind splits the job, the Workhorse builds the schedule, budget split and
        checklist, and the Devil’s Advocate hunts for mistakes and sends the plan back until it
        holds up.
      </p>
      <PlannerJob />
    </div>
  );
}
