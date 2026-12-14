/**
 * The black box replay's steps: the team room's turns as plain lines, one step per turn.
 *
 * Responsibility: name each step by its agent and round, keep the turn's own summary, and spell
 * out what it did: the Mastermind's goal and steps, the Workhorse's draft (blocks, rupees, tasks)
 * or the changes of a fix, the Devil's Advocate's verdict with how many problems went back to the
 * Workhorse and how many wait for the reader; the problems themselves travel as issues for the
 * shared IssueList. Boundary: pure; the turns are turns.ts's and the markup BlackBoxReplay's.
 */
import { countOf, formatInr } from '../../../core/format.js';
import { budgetTotal } from '../../../core/planner/plan-math.js';
import type { Provenance, ReviewIssue } from '../../../core/schemas/index.js';
import { AGENTS, AREA_LABELS, type AgentId } from '../../planner/labels.js';
import type { Turn, TurnDetail } from '../../planner/turns.js';

export interface ReplayStep {
  readonly id: string;
  readonly agent: AgentId;
  /** "Workhorse, fix round 1" */
  readonly title: string;
  readonly summary: string;
  readonly lines: readonly string[];
  /** The problems found, sent back or fixed in this step. */
  readonly issues: readonly ReviewIssue[];
  readonly issuesTitle: string;
  readonly provenance: Provenance;
}

type DetailOf<K extends TurnDetail['kind']> = Extract<TurnDetail, { readonly kind: K }>;

function stepLines(detail: DetailOf<'steps'>): string[] {
  return [
    `Goal: ${detail.goal}`,
    ...detail.steps.map(
      (step, index) =>
        `${String(index + 1)}. ${step.title} (${AREA_LABELS[step.area]}): ${step.instructions}`,
    ),
  ];
}

function planLines(detail: DetailOf<'plan'>): string[] {
  const { plan, fixed, changes } = detail;
  const draft = `${countOf(plan.schedule.length, 'schedule block')}, ${countOf(plan.budget.length, 'budget line')} adding up to ${formatInr(budgetTotal(plan.budget))}, and ${countOf(plan.checklist.length, 'task')}.`;
  if (fixed.length === 0) return [draft];
  return changes.length === 0 ? ['The plan reads the same as before.', draft] : [...changes];
}

function reviewLines(detail: DetailOf<'review'>): string[] {
  const back = detail.issues.filter((issue) => issue.fixBy === 'workhorse').length;
  const yours = detail.issues.length - back;
  const verdict = {
    approved: 'Verdict: approved.',
    'sent-back': `Verdict: sent back. ${countOf(back, 'problem')} went back to the Workhorse to fix.`,
    stopped: 'Verdict: stopped. Nothing more the Workhorse could fix, or no fix rounds left.',
  }[detail.outcome];
  return yours === 0 ? [verdict] : [verdict, `${countOf(yours, 'point')} left for you to decide.`];
}

function detailOf(turn: Turn): Pick<ReplayStep, 'lines' | 'issues' | 'issuesTitle'> {
  const { details } = turn;
  switch (details.kind) {
    case 'steps':
      return { lines: stepLines(details), issues: [], issuesTitle: '' };
    case 'plan':
      return { lines: planLines(details), issues: details.fixed, issuesTitle: 'Problems it fixed' };
    case 'review':
      return {
        lines: reviewLines(details),
        issues: details.issues,
        issuesTitle: details.outcome === 'approved' ? 'Notes it left' : 'Problems it found',
      };
  }
}

/**
 * The replay's steps, in the order the turns happened.
 * @example
 * replaySteps(turns)[0].title; // 'Mastermind'
 */
export function replaySteps(turns: readonly Turn[]): ReplayStep[] {
  return turns.map((turn) => ({
    id: turn.id,
    agent: turn.agent,
    title:
      turn.round === 0
        ? AGENTS[turn.agent].name
        : `${AGENTS[turn.agent].name}, fix round ${String(turn.round)}`,
    summary: turn.summary,
    provenance: turn.provenance,
    ...detailOf(turn),
  }));
}
