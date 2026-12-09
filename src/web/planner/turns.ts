/**
 * The team's transcript: one turn per agent answer, with the sentence that describes it.
 *
 * Responsibility: turn each agent's reply into a `Turn` (who, which fix round, a one-line summary,
 * the detail behind a disclosure and the provenance), so the page can show what happened in plain
 * words. Boundary: pure functions; the order of the turns and the requests belong to
 * orchestrate.ts, and the markup to Transcript.tsx.
 */
import type {
  AdvocateResponse,
  EventPlan,
  MastermindResponse,
  PlanStep,
  Provenance,
  ReviewIssue,
  WorkhorseResponse,
} from '../../core/schemas/index.js';
import { AGENTS, type AgentId } from './labels.js';

/** What a turn can open up to show. */
export type TurnDetails =
  | { readonly kind: 'steps'; readonly goal: string; readonly steps: readonly PlanStep[] }
  | { readonly kind: 'plan'; readonly plan: EventPlan; readonly fixed: readonly ReviewIssue[] }
  | { readonly kind: 'review'; readonly issues: readonly ReviewIssue[] };

export interface Turn {
  /** Unique within a run, so a list can key on it. */
  readonly id: string;
  readonly agent: AgentId;
  /** 0 for the first pass, 1 and up for each fix round. */
  readonly round: number;
  readonly summary: string;
  readonly details: TurnDetails;
  readonly provenance: Provenance;
}

/**
 * "1 problem", "3 problems".
 * @example
 * countOf(3, 'problem'); // '3 problems'
 */
export function countOf(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? '' : 's'}`;
}

function turnId(agent: AgentId, round: number): string {
  return `${agent}-${String(round)}`;
}

/**
 * The Mastermind's turn: the steps it handed on.
 * @example
 * mastermindTurn(response).summary; // 'Mastermind split the work into 4 steps'
 */
export function mastermindTurn(response: MastermindResponse): Turn {
  const { goal, steps } = response.steps;
  return {
    id: turnId('mastermind', 0),
    agent: 'mastermind',
    round: 0,
    summary: `${AGENTS.mastermind.name} split the work into ${countOf(steps.length, 'step')}`,
    details: { kind: 'steps', goal, steps },
    provenance: response.provenance,
  };
}

/**
 * The Workhorse's turn: the first draft (round 0, `fixed` empty) or a fix of the listed issues.
 * @example
 * workhorseTurn(response, 1, issues).summary; // 'Workhorse fixed 3 problems'
 */
export function workhorseTurn(
  response: WorkhorseResponse,
  round: number,
  fixed: readonly ReviewIssue[],
): Turn {
  const name = AGENTS.workhorse.name;
  return {
    id: turnId('workhorse', round),
    agent: 'workhorse',
    round,
    summary:
      round === 0
        ? `${name} drafted the schedule, budget and checklist`
        : `${name} fixed ${countOf(fixed.length, 'problem')}`,
    details: { kind: 'plan', plan: response.plan, fixed },
    provenance: response.provenance,
  };
}

/** The sentence for a review: approved, sent back for a fix, or finished with open problems. */
function reviewSummary(response: AdvocateResponse, round: number, willFix: boolean): string {
  const name = AGENTS.advocate.name;
  const { verdict, issues } = response.review;
  if (verdict === 'approved') {
    return issues.length === 0
      ? `${name} approved the plan`
      : `${name} approved the plan and left ${countOf(issues.length, 'note')} for you`;
  }
  if (willFix) return `${name} found ${countOf(issues.length, 'problem')} and sent the plan back`;
  const rounds = round === 0 ? '' : ` after ${countOf(round, 'fix round')}`;
  return `${name} stopped with ${countOf(issues.length, 'open problem')}${rounds}`;
}

/**
 * The Devil's Advocate's turn. `willFix` says whether the plan goes back to the Workhorse.
 * @example
 * advocateTurn(response, 0, true).summary; // "Devil's Advocate found 3 problems and sent the plan back"
 */
export function advocateTurn(response: AdvocateResponse, round: number, willFix: boolean): Turn {
  return {
    id: turnId('advocate', round),
    agent: 'advocate',
    round,
    summary: reviewSummary(response, round, willFix),
    details: { kind: 'review', issues: response.review.issues },
    provenance: response.provenance,
  };
}
