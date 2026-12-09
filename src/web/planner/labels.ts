/**
 * Reader-facing names for the planner's closed unions and for the three agents.
 *
 * Responsibility: one table per union (event types, venues, budget lines, plan areas, severities,
 * issue sources) and one profile per agent, each keyed by core's union so a new value is a compile
 * error until it has words. Boundary: words only; no logic and no markup.
 */
import type {
  BudgetCategory,
  EventType,
  IssueSeverity,
  IssueSource,
  PlanArea,
  VenueKind,
} from '../../core/schemas/index.js';

export const EVENT_TYPE_LABELS: Readonly<Record<EventType, string>> = {
  college_fest: 'College fest',
  workshop: 'Workshop',
  birthday_party: 'Birthday party',
  meetup: 'Meetup',
  office_party: 'Office party',
  family_function: 'Family function',
};

export const VENUE_LABELS: Readonly<Record<VenueKind, string>> = {
  indoor: 'Indoor',
  outdoor: 'Outdoor (open air)',
};

export const BUDGET_LINE_NAMES: Readonly<Record<BudgetCategory, string>> = {
  venue: 'Venue',
  food: 'Food and drinks',
  decor: 'Decor',
  entertainment: 'Entertainment',
  logistics: 'Logistics',
  printing_gifts: 'Printing and gifts',
  contingency: 'Contingency (spare money)',
};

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
