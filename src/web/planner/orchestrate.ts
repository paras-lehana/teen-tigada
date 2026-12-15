/**
 * The trio's run: Mastermind, then Workhorse, then Devil's Advocate, with fix rounds.
 *
 * Responsibility: call the three agents in order, send a plan back to the Workhorse with the
 * issues it can fix while the Advocate says "send back" and fewer than MAX_FIX_ROUNDS rounds were
 * spent, and report every step (turns so far, the agent now working, the final result or the
 * first failure). Boundary: no React; each call's failure comes back as a result and ends the run
 * early with the words lib/api.ts already made for it, a stopped run (aborted signal) reports
 * nothing more, and only an unforeseen exception ends it with UNEXPECTED_STOP_MESSAGE.
 */
import {
  type BudgetCategory,
  type EventDetails,
  type EventPlan,
  MAX_FIX_ROUNDS,
  type MastermindOutput,
  type Review,
} from '../../core/schemas/index.js';
import type { ApiResult } from '../lib/api.js';
import { askAdvocate, askMastermind, askWorkhorse } from './api.js';
import type { AgentId } from './labels.js';
import { type Turn, advocateTurn, issuesFixedBy, mastermindTurn, workhorseTurn } from './turns.js';

/** The saved copy a plan on the page came from. */
export interface SavedRef {
  readonly id: string;
  readonly rev: number;
  readonly locks: readonly BudgetCategory[];
}

/** What a finished run hands to the plan view. `today` is India's date when the run started. */
export interface TrioResult {
  readonly event: EventDetails;
  readonly plan: EventPlan;
  readonly review: Review;
  readonly today: string;
  /** The dashboard's ready-made example, never a visitor's own plan. */
  readonly sample?: true;
  /** Set on a plan opened from its ID or from this device: where it is saved, and its locks. */
  readonly saved?: SavedRef;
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

/** One run's shared state: the turns so far, the way to report a step, and why it ended early. */
interface RunState {
  readonly event: EventDetails;
  readonly signal: AbortSignal;
  readonly turns: Turn[];
  readonly show: (active: AgentId | null, error?: string, result?: TrioResult) => void;
  /**
   * The failed call's words. runTrio reports them after its guard, so a report callback that
   * throws on them rejects the run rather than being taken for an unexpected stop.
   */
  failure: string | undefined;
}

/** The Mastermind's steps and the Workhorse's first plan from them. */
interface Drafted {
  readonly steps: MastermindOutput;
  readonly plan: EventPlan;
}

/** A plan that has been through the Advocate at least once. */
interface Checked {
  readonly plan: EventPlan;
  readonly review: Review;
}

/**
 * The reply's value, or undefined when the run ends here: a failed call leaves its words on
 * `run.failure`, and a stopped run leaves nothing (its newer run owns the page).
 */
function valueOrEnd<T>(result: ApiResult<T>, run: RunState): T | undefined {
  if (run.signal.aborted) return undefined;
  if (!result.ok) {
    run.failure = result.error.message;
    return undefined;
  }
  return result.value;
}

/** True when the plan goes back for another fix: sent back, a fixable issue and rounds left. */
function needsFix(review: Review, round: number): boolean {
  return (
    review.verdict === 'send_back' &&
    round < MAX_FIX_ROUNDS &&
    issuesFixedBy(review, 'workhorse').length > 0
  );
}

/** Asks the Advocate about `plan` and records its turn. */
async function check(run: RunState, plan: EventPlan, round: number): Promise<Review | undefined> {
  run.show('advocate');
  const reply = valueOrEnd(await askAdvocate({ event: run.event, plan, round }, run.signal), run);
  if (reply === undefined) return undefined;
  run.turns.push(advocateTurn(reply, round, needsFix(reply.review, round)));
  return reply.review;
}

/** The Mastermind's steps and the Workhorse's first plan; undefined when the run ended. */
async function draft(run: RunState): Promise<Drafted | undefined> {
  const { event, signal, turns } = run;
  run.show('mastermind');
  const mind = valueOrEnd(await askMastermind({ event }, signal), run);
  if (mind === undefined) return undefined;
  turns.push(mastermindTurn(mind));
  const steps = mind.steps;

  run.show('workhorse');
  const first = valueOrEnd(await askWorkhorse({ event, steps }, signal), run);
  if (first === undefined) return undefined;
  turns.push(workhorseTurn(first, 0, []));
  return { steps, plan: first.plan };
}

/**
 * Reviews `drafted.plan`, then sends the latest plan back for fixes while the Advocate asks and
 * rounds are left; undefined when the run ended.
 */
async function reviewAndFix(run: RunState, drafted: Drafted): Promise<Checked | undefined> {
  const { event, signal, turns } = run;
  const { steps } = drafted;
  let plan = drafted.plan;
  for (let round = 0; ; round += 1) {
    const review = await check(run, plan, round);
    if (review === undefined) return undefined;
    if (!needsFix(review, round)) return { plan, review };
    const issues = issuesFixedBy(review, 'workhorse');
    run.show('workhorse');
    const fix = valueOrEnd(
      await askWorkhorse({ event, steps, previous: plan, issues }, signal),
      run,
    );
    if (fix === undefined) return undefined;
    turns.push(workhorseTurn(fix, round + 1, issues, plan));
    plan = fix.plan;
  }
}

/** The drafted plan after its review and fix rounds; undefined when the run ended. */
async function draftAndReview(run: RunState): Promise<Checked | undefined> {
  const drafted = await draft(run);
  if (drafted === undefined) return undefined;
  return reviewAndFix(run, drafted);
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
  const run: RunState = { event, signal, turns, show, failure: undefined };

  try {
    const checked = await draftAndReview(run);
    if (checked !== undefined) {
      show(null, undefined, { event, plan: checked.plan, review: checked.review, today });
    }
  } catch {
    // Expected failures come back as results above; only a bug in this file, an agent client or
    // the report callback lands here, and the reader still gets a way out.
    show(null, UNEXPECTED_STOP_MESSAGE);
    return;
  }
  if (run.failure !== undefined) show(null, run.failure);
}
