/**
 * The trio's run on the server, for the doors without a browser (WhatsApp, voice, the tool API).
 *
 * Responsibility: the same loop the web page runs — Mastermind, Workhorse, Devil's Advocate, then
 * up to MAX_FIX_ROUNDS fix-and-review rounds while the Advocate sends back issues the Workhorse
 * can fix — through the same jobs, guards, offline twins and tested rules, and a short log of each
 * agent's turn (who, round, model, seconds, what it found) for the black-box replay.
 * Boundary: no HTTP; the caller validated the event and passes India's date. Every model problem
 * is absorbed by the job runner's offline twins, so a run always ends with a checked plan.
 */
import { buildReview } from '../../core/planner/risks.js';
import {
  type EventDetails,
  type EventPlan,
  MAX_FIX_ROUNDS,
  type Review,
  type ReviewIssue,
} from '../../core/schemas/planner.js';
import type { Provenance } from '../../core/schemas/api.js';
import type { JobRunner } from '../genai/job-runner.js';
import {
  advocateJob,
  mastermindJob,
  workhorseDraftJob,
  workhorseFixJob,
} from '../routes/trio-jobs.js';

export type TrioAgent = 'mastermind' | 'workhorse' | 'advocate';

/** One agent's turn, as the black box shows it. */
export interface TrioTurnLog {
  readonly agent: TrioAgent;
  readonly round: number;
  readonly provenance: Provenance;
  readonly note: string;
}

export interface ServerTrioResult {
  readonly plan: EventPlan;
  readonly review: Review;
  /** Fix rounds the Workhorse ran after the first review. */
  readonly rounds: number;
  /** Issues the Workhorse fixed over the run. */
  readonly resolved: number;
  readonly turns: readonly TrioTurnLog[];
}

const fixable = (review: Review): ReviewIssue[] =>
  review.issues.filter((issue) => issue.fixBy === 'workhorse');

function needsFix(review: Review, round: number): boolean {
  return review.verdict === 'send_back' && round < MAX_FIX_ROUNDS && fixable(review).length > 0;
}

function reviewNote(review: Review): string {
  if (review.verdict === 'approved')
    return `Approved with ${String(review.issues.length)} note(s).`;
  return `Sent back ${String(fixable(review).length)} issue(s) to fix.`;
}

/**
 * Runs the three agents on one event and returns the checked plan with its turn log.
 * @example
 * const { plan, review } = await runTrioOnServer(runner, event, '2026-12-14');
 */
export async function runTrioOnServer(
  runner: JobRunner,
  event: EventDetails,
  today: string,
  signal?: AbortSignal,
): Promise<ServerTrioResult> {
  const turns: TrioTurnLog[] = [];
  const mind = await runner.run(mastermindJob, { event, today }, signal);
  const steps = mind.output;
  turns.push({ agent: 'mastermind', round: 0, provenance: mind.provenance, note: steps.goal });

  const first = await runner.run(workhorseDraftJob, { event, steps, today }, signal);
  turns.push({ agent: 'workhorse', round: 0, provenance: first.provenance, note: 'First draft.' });

  let plan = first.output;
  let resolved = 0;
  for (let round = 0; ; round += 1) {
    const check = await runner.run(advocateJob, { event, plan, today }, signal);
    const risks = check.fallbackReason === undefined ? check.output : undefined;
    const review = buildReview(event, plan, today, risks, round);
    turns.push({
      agent: 'advocate',
      round,
      provenance: check.provenance,
      note: reviewNote(review),
    });
    if (!needsFix(review, round)) return { plan, review, rounds: round, resolved, turns };
    const issues = fixable(review);
    const fix = await runner.run(
      workhorseFixJob,
      { event, steps, previous: plan, issues, today },
      signal,
    );
    resolved += issues.length;
    turns.push({
      agent: 'workhorse',
      round: round + 1,
      provenance: fix.provenance,
      note: `Fixed ${String(issues.length)} issue(s).`,
    });
    plan = fix.output;
  }
}
