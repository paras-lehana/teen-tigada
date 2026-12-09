/**
 * The trio's run: Mastermind, then Workhorse, then Devil's Advocate, with fix rounds.
 *
 * Responsibility: call the three agents in order, send a plan back to the Workhorse with the
 * issues it can fix while the Advocate says "send back" and fewer than MAX_FIX_ROUNDS rounds were
 * spent, and report every step (turns so far, the agent now working, the final result or the
 * first failure). Boundary: no React; a stopped run (aborted signal) reports nothing more, and a
 * failed call ends the run with the words lib/api.ts already made for it.
 */
import {
  type EventDetails,
  type EventPlan,
  MAX_FIX_ROUNDS,
  type Review,
  type ReviewIssue,
} from '../../core/schemas/index.js';
import type { ApiResult } from '../lib/api.js';
import { askAdvocate, askMastermind, askWorkhorse } from './api.js';
import type { AgentId } from './labels.js';
import { type Turn, advocateTurn, mastermindTurn, workhorseTurn } from './turns.js';

/** What a finished run hands to the plan view. `today` is India's date when the run started. */
export interface TrioResult {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly review: Review;
  readonly today: string;
}

/** One report: the turns so far, who is working now, and how the run ended (if it did). */
export interface Progress {
  readonly turns: readonly Turn[];
  readonly active: AgentId | null;
  readonly error: string | undefined;
  readonly result: TrioResult | undefined;
}

export interface TrioRun {
  readonly event: EventDetails;
  readonly today: string;
  readonly signal: AbortSignal;
  readonly report: (progress: Progress) => void;
}

export const UNEXPECTED_STOP_MESSAGE = 'The team stopped unexpectedly. Please try again.';

/** Thrown inside a run to end it with a reader-safe message; never leaves this file. */
class StepFailed extends Error {}

/** The reply's value, or an end to the run when the call failed or the run was stopped. */
function unwrap<T>(result: ApiResult<T>, signal: AbortSignal): T {
  if (signal.aborted) throw new StepFailed('The run was stopped.');
  if (!result.ok) throw new StepFailed(result.error.message);
  return result.value;
}

/** The issues the Workhorse can fix; the ones marked "you" wait for the reader. */
function fixableIssues(review: Review): ReviewIssue[] {
  return review.issues.filter((issue) => issue.fixBy === 'workhorse');
}

/** True when the plan goes back for another fix: sent back, a fixable issue and rounds left. */
function needsFix(review: Review, round: number): boolean {
  return (
    review.verdict === 'send_back' && round < MAX_FIX_ROUNDS && fixableIssues(review).length > 0
  );
}

/**
 * Runs the whole trio for one event and reports each step.
 * @example
 * await runTrio({ event, today: '2026-12-09', signal, report: (progress) => setState(progress) });
 */
export async function runTrio({ event, today, signal, report }: TrioRun): Promise<void> {
  const turns: Turn[] = [];
  const show = (active: AgentId | null, error?: string, result?: TrioResult): void => {
    if (!signal.aborted) report({ turns: [...turns], active, error, result });
  };

  /** Asks the Advocate about `plan` and records its turn. */
  async function check(plan: EventPlan, round: number): Promise<Review> {
    show('advocate');
    const reply = unwrap(await askAdvocate({ event, plan, round }, signal), signal);
    turns.push(advocateTurn(reply, round, needsFix(reply.review, round)));
    return reply.review;
  }

  try {
    show('mastermind');
    const mind = unwrap(await askMastermind({ event }, signal), signal);
    turns.push(mastermindTurn(mind));
    const steps = mind.steps;

    show('workhorse');
    const draft = unwrap(await askWorkhorse({ event, steps }, signal), signal);
    turns.push(workhorseTurn(draft, 0, []));

    let plan = draft.plan;
    let round = 0;
    let review = await check(plan, round);
    while (needsFix(review, round)) {
      round += 1;
      const issues = fixableIssues(review);
      show('workhorse');
      const fix = unwrap(
        await askWorkhorse({ event, steps, previous: plan, issues }, signal),
        signal,
      );
      turns.push(workhorseTurn(fix, round, issues));
      plan = fix.plan;
      review = await check(plan, round);
    }
    show(null, undefined, { event, plan, review, today });
  } catch (failure) {
    show(null, failure instanceof StepFailed ? failure.message : UNEXPECTED_STOP_MESSAGE);
  }
}
