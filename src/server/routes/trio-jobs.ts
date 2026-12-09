/**
 * The three agents' AI jobs: Mastermind, Workhorse (first draft and fix) and Devil's Advocate.
 *
 * Responsibility: pair each agent's output contract and output-token cap with its prompt, guard
 * and offline twin, so the job runner can ask the model and fall back the same way for every
 * agent. Boundary: definitions only; prompts, guards, rules and offline twins are core's pure
 * functions, and routes/trio.ts does the HTTP wiring.
 */
import {
  guardMastermind,
  guardWorkhorseDraft,
  guardWorkhorseFix,
} from '../../core/planner/guards.js';
import { mastermindOffline, workhorseOffline } from '../../core/planner/offline.js';
import {
  type AdvocateInput,
  type PlannerInput,
  type WorkhorseDraftInput,
  type WorkhorseFixInput,
  advocatePrompt,
  mastermindPrompt,
  workhorsePrompt,
} from '../../core/planner/prompts.js';
import { repairPlan } from '../../core/planner/repair.js';
import { guardModelRisks } from '../../core/planner/risks.js';
import {
  type EventPlan,
  type MastermindOutput,
  type ModelRisks,
  eventPlanSchema,
  mastermindOutputSchema,
  modelRisksSchema,
} from '../../core/schemas/planner.js';
import type { AiJob } from '../genai/job-runner.js';

/** Six steps of a short title and a 160-character line are about 500 tokens; 1,024 leaves room. */
const MASTERMIND_MAX_OUTPUT_TOKENS = 1_024;
/**
 * A full plan (16 schedule blocks, 7 budget lines, 24 tasks with notes) runs to about 2,500
 * tokens of JSON; 4,096 keeps a long plan from being cut off mid-object.
 */
const WORKHORSE_MAX_OUTPUT_TOKENS = 4_096;
/** Four risks of two short lines each are about 400 tokens. */
const ADVOCATE_MAX_OUTPUT_TOKENS = 1_024;

/** Mastermind: the model proposes steps; they must cover every area with unique ids. */
export const mastermindJob: AiJob<PlannerInput, MastermindOutput> = {
  name: 'trio-mastermind',
  outputSchema: mastermindOutputSchema,
  maxOutputTokens: MASTERMIND_MAX_OUTPUT_TOKENS,
  prompt: mastermindPrompt,
  guard: guardMastermind,
  offline: ({ event, today }) => mastermindOffline(event, today),
};

/** Workhorse first draft: only a broken structure is rejected; mistakes go to the review. */
export const workhorseDraftJob: AiJob<WorkhorseDraftInput, EventPlan> = {
  name: 'trio-workhorse',
  outputSchema: eventPlanSchema,
  maxOutputTokens: WORKHORSE_MAX_OUTPUT_TOKENS,
  prompt: workhorsePrompt,
  guard: guardWorkhorseDraft,
  offline: ({ event, today }) => workhorseOffline(event, today),
};

/** Workhorse fix: must pass the rules, else the offline repair answers, so fixing converges. */
export const workhorseFixJob: AiJob<WorkhorseFixInput, EventPlan> = {
  name: 'trio-workhorse-fix',
  outputSchema: eventPlanSchema,
  maxOutputTokens: WORKHORSE_MAX_OUTPUT_TOKENS,
  prompt: workhorsePrompt,
  guard: (plan, { event, today }) => guardWorkhorseFix(plan, event, today),
  offline: ({ event, previous, issues, today }) => repairPlan(event, previous, issues, today),
};

/** Devil's Advocate soft risks; offline it adds none here and core's offline risks stand in. */
export const advocateJob: AiJob<AdvocateInput, ModelRisks> = {
  name: 'trio-advocate',
  outputSchema: modelRisksSchema,
  maxOutputTokens: ADVOCATE_MAX_OUTPUT_TOKENS,
  prompt: advocatePrompt,
  guard: (risks, { event, plan, today }) => guardModelRisks(risks, event, plan, today),
  offline: () => ({ risks: [] }),
};
