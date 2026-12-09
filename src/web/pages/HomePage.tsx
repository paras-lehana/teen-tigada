/**
 * The home page: the hero that states the one job, then the planner itself.
 *
 * Responsibility: the page's h1 (the one job), a one-line explainer of the three agents, the
 * checks that make the plan trustworthy, the hero drawing, and the planner. Boundary: the
 * planner owns the form, the team room and the plan; this file adds no state of its own.
 */
import type { ReactElement } from 'react';
import { usePageTitle } from '../lib/use-page-title.js';
import { PlannerJob } from '../planner/PlannerJob.js';
import { TrioArt } from './TrioArt.js';

/** What the Devil's Advocate's code checks on every plan (see src/core/planner/checks*.ts). */
const PROOFS = [
  'Budget adds up to the rupee',
  'No clashing timings',
  'Outdoor music off by 10 PM',
  'Every turn says who wrote it',
] as const;

export function HomePage(): ReactElement {
  usePageTitle('Plan your event');
  return (
    <div className="stack">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__copy">
          <p className="hero__eyebrow">Teen tigada, kaam bigada? Not this time.</p>
          <h1 id="hero-title" className="hero__title">
            Plan your event with a team of <span className="hero__mark">three AI agents</span> that
            check each other
          </h1>
          <p className="lead">
            The Mastermind splits the job, the Workhorse builds the schedule, budget split and
            checklist, and the Devil’s Advocate hunts for mistakes and sends the plan back until it
            holds up.
          </p>
          <ul className="hero__proofs plain-list" aria-label="Checked by code on every plan">
            {PROOFS.map((proof) => (
              <li key={proof} className="hero__proof">
                {proof}
              </li>
            ))}
          </ul>
        </div>
        <div className="hero__art">
          <TrioArt />
        </div>
      </section>
      <PlannerJob />
    </div>
  );
}
