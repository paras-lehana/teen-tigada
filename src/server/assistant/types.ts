/**
 * The assistant's shared server types: what a tool receives and returns, and what a chat
 * remembers between messages.
 *
 * Responsibility: one place for the tool contract, so the brain, the tool runners, the WhatsApp
 * door and the authenticated API agree on it. Boundary: types only.
 */
import type { AssistantSource, RouterArgs } from '../../core/assistant/router.js';
import type { Provenance } from '../../core/schemas/api.js';
import type {
  AssistantAction,
  AssistantTool,
  FormFill,
  ToolCard,
} from '../../core/schemas/assistant.js';
import type {
  BudgetCategory,
  EventDetails,
  EventPlan,
  Review,
} from '../../core/schemas/planner.js';
import type { WeatherReport } from '../../core/schemas/weather.js';
import type { LlmClient } from '../genai/llm-client.js';
import type { Logger } from '../logger.js';
import type { JobRunner } from '../genai/job-runner.js';

/** What one chat remembers: the event it is about, its plan and any details collected so far. */
export interface ChatMemory {
  readonly event?: EventDetails;
  readonly plan?: EventPlan;
  readonly review?: Review;
  readonly rounds?: number | undefined;
  readonly resolved?: number | undefined;
  readonly fill: FormFill;
  /** Budget lines locked on the page; a what-if never moves them. */
  readonly locks?: readonly BudgetCategory[];
  /** The ID the plan is saved under, and the revision this memory holds. */
  readonly planId?: string;
  readonly rev?: number;
}

export const EMPTY_MEMORY: ChatMemory = { fill: {} };

/** The doors with a page beside the chat: the answer opens a tab or fills the form there. */
export const PAGE_SOURCES: ReadonlySet<AssistantSource> = new Set(['web', 'voice']);

/** Looks up the weather at an event (a live forecast, past years, or the offline averages). */
export type WeatherLookup = (input: {
  readonly event: EventDetails;
  readonly plan?: EventPlan;
  /** A city named in the message, before the event's own. */
  readonly city?: string;
  readonly signal?: AbortSignal;
}) => Promise<WeatherReport>;

export interface ToolContext {
  readonly args: RouterArgs;
  readonly message: string;
  readonly today: string;
  readonly source: AssistantSource;
  readonly memory: ChatMemory;
  readonly runner: JobRunner;
  /** The planner's LLM client, for the one plain Solo call of the arena. */
  readonly llm: LlmClient;
  /** The assistant's own fast client, for short writing jobs (a Plan B written for the words). */
  readonly fastLlm: LlmClient;
  /** Absent in setups without a weather client: tools then use the offline averages. */
  readonly weather?: WeatherLookup;
  /** For fixed hints only (a model draft rejected by code's checks); never the person's words. */
  readonly logger?: Logger;
  readonly newNonce: () => string;
  readonly signal?: AbortSignal;
}

/** What a tool hands back; the brain joins it with the model's opening line. */
export interface ToolOutcome {
  /** Replaces the model's line when the tool knows better (missing details, no plan yet). */
  readonly reply?: string;
  readonly card?: ToolCard;
  readonly action?: AssistantAction;
  readonly suggestions?: readonly string[];
  /** The chat's memory after the tool (a new plan, collected details). */
  readonly memory?: ChatMemory;
}

export type ToolRunner = (context: ToolContext) => ToolOutcome | Promise<ToolOutcome>;

/** The router's decision: the opening line, the tool, its arguments and who decided. */
export interface RoutedMessage {
  readonly reply: string;
  readonly tool: AssistantTool;
  readonly args: RouterArgs;
  readonly suggestions: readonly string[];
  readonly provenance: Provenance;
}
