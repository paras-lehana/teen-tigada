/**
 * The assistant's tool registry: one runner per tool name, shared by every door.
 *
 * Responsibility: map each `AssistantTool` to the function that does its work, so the website
 * chat, voice, WhatsApp and the authenticated API run the same code for the same name. The two
 * tools without an engine are here: the rules (the Devil's Advocate's checks, or why the chat's
 * plan was sent back) and the FAQ (the model's own line from the product facts). Boundary: lookup
 * only; each runner lives with its engine's wiring.
 */
import { rulesCard } from '../../core/assistant/cards-more.js';
import type { AssistantTool } from '../../core/schemas/assistant.js';
import { budgetRisk, passport, whatIf } from './tool-checks.js';
import { reality } from './tool-reality.js';
import { arena, drill, eventKit, tasks } from './tool-more.js';
import { fillForm, planEvent } from './tool-plan.js';
import { savedPlanTool } from './saved-plans.js';
import type { ToolOutcome, ToolRunner } from './types.js';

const explainRules: ToolRunner = (context): ToolOutcome => ({
  card: rulesCard(context.memory.review),
  suggestions: ['Why three agents?', 'Run a rain drill', 'What can you do?'],
});

/** The model's line is the answer; nothing to run. */
const faq: ToolRunner = (): ToolOutcome => ({});

/** Every tool the assistant and the API can run, by name. */
export const TOOL_RUNNERS: Readonly<Record<AssistantTool, ToolRunner>> = {
  fill_form: fillForm,
  plan_event: planEvent,
  what_if: whatIf,
  drill,
  budget_risk: budgetRisk,
  reality_check: reality,
  event_kit: eventKit,
  tasks,
  passport,
  saved_plan: savedPlanTool,
  arena,
  explain_rules: explainRules,
  faq,
};
