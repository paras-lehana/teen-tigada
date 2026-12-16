/**
 * Reader-facing words for the planner: its closed unions, the three agents and the submit button.
 *
 * Responsibility: one table per union (event types, venues, budget lines, plan areas, severities,
 * issue sources, review verdicts) and one profile per agent, each keyed by core's union so a new
 * value is a compile error until it has words; the titles of the review's issue lists; and the
 * submit button's label that other sentences quote. Boundary: words, plus each verdict's class
 * word; no logic and no markup.
 */
import type { IssueSeverity, IssueSource, PlanArea, VenueKind } from '../../core/schemas/index.js';

export { EVENT_TYPE_LABELS } from '../../core/planner/event-type-labels.js';

export const VENUE_LABELS: Readonly<Record<VenueKind, string>> = {
  indoor: 'Indoor',
  outdoor: 'Outdoor (open air)',
};

export { BUDGET_LINE_NAMES } from '../../core/planner/line-names.js';

export const AREA_LABELS: Readonly<Record<PlanArea, string>> = {
  schedule: 'Schedule',
  budget: 'Budget',
  checklist: 'Checklist',
};

export const SEVERITY_LABELS: Readonly<Record<IssueSeverity, string>> = {
  high: 'High risk',
  medium: 'Medium risk',
  low: 'Low risk',
};

/** Who raised an issue, in words that say how much to trust it: a tested rule or a model's view. */
export const SOURCE_LABELS: Readonly<Record<IssueSource, string>> = {
  rule: 'Checked by code',
  model: 'AI risk review',
};

/** What each verdict says wherever the plan shows it. */
/**
 * Where the finished plan stands for the reader: approved outright, approved with points only the
 * reader can settle (budget, date or guests), or left with problems the team could not fix.
 */
export type PlanStanding = 'approved' | 'needs_you' | 'open';

interface StandingWords {
  /** The line under the plan's heading. */
  readonly line: string;
  /** The bold opening of the Checked section's verdict. */
  readonly title: string;
  /** The rest of that sentence, straight after the title. */
  readonly detail: string;
  /** The modifier on the Checked section's verdict class (`verdict--open`). */
  readonly tone: 'approved' | 'decide' | 'open';
  /** The verdict in the plain-text plan (copy and download). */
  readonly text: string;
}

export const STANDING_WORDS: Readonly<Record<PlanStanding, StandingWords>> = {
  approved: {
    line: 'Verified by the Devil’s Advocate: approved.',
    title: 'Approved',
    detail:
      ': the Devil’s Advocate checked this plan against every rule. Any notes below are advice you can take or leave.',
    tone: 'approved',
    text: 'Approved: the plan passed every check.',
  },
  needs_you: {
    line: 'Checked by the Devil’s Advocate: approved, with decisions for you.',
    title: 'Approved, with decisions for you',
    detail:
      ': the team settled everything it can change. What is left is the budget, the date or the guest count, which only you can change.',
    tone: 'decide',
    text: 'Approved, with decisions for you: the team settled everything it can change.',
  },
  open: {
    line: 'Checked by the Devil’s Advocate: some problems are still open.',
    title: 'Not fully approved',
    detail: ': the team could not settle everything, so the problems below are still open.',
    tone: 'open',
    text: 'Not fully approved: some problems are still open.',
  },
};

/**
 * The titles of the review's issue lists, shared by the Checked section and the text plan so the
 * page and the copied plan name them alike.
 */
export const ISSUE_GROUP_TITLES: Readonly<
  Record<'needsYou' | 'stillOpen' | 'worthChecking', string>
> = {
  needsYou: 'Needs your decision',
  stillOpen: 'Still open',
  worthChecking: 'Worth checking',
};

/** The submit button's words; the hints that tell the reader to press it quote them. */
export const SUBMIT_LABEL = 'Plan my event';

/** The three agents, in the order they first speak. */
export const AGENT_IDS = ['mastermind', 'workhorse', 'advocate'] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export interface AgentProfile {
  readonly name: string;
  /** What the agent does, in a few words, under its name. */
  readonly role: string;
  /** The busy-state sentence while its call is out. */
  readonly busy: string;
  /** The past-tense verb on its provenance badge ("Planned with Gemini"). */
  readonly verb: string;
}

export const AGENTS: Readonly<Record<AgentId, AgentProfile>> = {
  mastermind: {
    name: 'Mastermind',
    role: 'Plans: splits the job into steps',
    busy: 'Mastermind is splitting the job into steps…',
    verb: 'Planned',
  },
  workhorse: {
    name: 'Workhorse',
    role: 'Builds: schedule, budget and checklist',
    busy: 'Workhorse is building the plan…',
    verb: 'Built',
  },
  advocate: {
    name: "Devil's Advocate",
    role: 'Checks: hunts for mistakes and risks',
    busy: "Devil's Advocate is checking the plan…",
    verb: 'Checked',
  },
};
