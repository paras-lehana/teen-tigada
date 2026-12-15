/**
 * Assistant contracts: what the chat, the voice bot and the WhatsApp door send and get back.
 *
 * Responsibility: one zod schema per hand-off of the site's assistant ("Trishund"): a question with
 * the recent thread and what is on the page, and an answer with an optional card, an action the
 * page may take (fill the form, open a toolkit tab), suggested next questions and provenance.
 * The web's widget, the server's routes and the authenticated tool API all read these.
 * Boundary: shapes and limits only; the brain lives in src/server/assistant/, the tools it calls
 * in src/core/tools/.
 */
import { z } from 'zod';
import { planIdSchema } from '../plans/plan-contracts.js';
import { provenanceSchema } from './api.js';
import { lineSchema } from './common.js';
import {
  BUDGET_CATEGORIES,
  eventDetailsSchema,
  eventPlanSchema,
  EVENT_TYPES,
  VENUE_KINDS,
} from './planner.js';

/** One message a person types or says; long enough for a full event brief, short enough for one prompt. */
export const MAX_ASSISTANT_MESSAGE_CHARS = 1_200;
/** Earlier turns sent with a question; older ones are dropped by the client. */
export const MAX_ASSISTANT_HISTORY = 12;
/** One reply, as shown in the chat bubble. */
export const MAX_ASSISTANT_REPLY_CHARS = 2_400;
/** Suggested follow-up questions under an answer. */
export const MAX_SUGGESTIONS = 4;
/** Lines on one tool card. */
export const MAX_CARD_LINES = 12;
/** A voice clip, base64: about 45 seconds of compressed speech. */
export const MAX_VOICE_BASE64_CHARS = 900_000;
/** A reply read aloud, base64 MP3. */
export const MAX_SPEECH_BASE64_CHARS = 3_000_000;

/** The toolkit tabs the assistant can open under a finished plan. */
export const TOOLKIT_TABS = [
  'what_if',
  'drill',
  'budget_risk',
  'reality_check',
  'event_kit',
  'tasks',
  'arena',
  'passport',
] as const;
export type ToolkitTab = (typeof TOOLKIT_TABS)[number];

/** Everything the assistant can do; the same names are the authenticated API's tools. */
export const ASSISTANT_TOOLS = [
  'fill_form',
  'plan_event',
  'what_if',
  'drill',
  'budget_risk',
  'reality_check',
  'event_kit',
  'tasks',
  'passport',
  'saved_plan',
  'arena',
  'explain_rules',
  'faq',
] as const;
export type AssistantTool = (typeof ASSISTANT_TOOLS)[number];

/** Languages the voice bot hears and speaks. */
export const VOICE_LANGUAGES = ['en-IN', 'hi-IN'] as const;
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number];

const turnSchema = z.strictObject({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(MAX_ASSISTANT_REPLY_CHARS),
});
export type AssistantTurn = z.infer<typeof turnSchema>;

/** What the page knows: the event and plan on screen, and which page the person is on. */
export const assistantContextSchema = z.strictObject({
  event: eventDetailsSchema.optional(),
  plan: eventPlanSchema.optional(),
  page: z.enum(['home', 'about', 'passport', 'other']).optional(),
  /** Budget lines the reader locked on the page: a change never moves them. */
  locks: z.array(z.enum(BUDGET_CATEGORIES)).max(BUDGET_CATEGORIES.length).optional(),
  /** The ID the page's plan is saved under. */
  planId: planIdSchema.optional(),
});
export type AssistantContext = z.infer<typeof assistantContextSchema>;

/** Form values the assistant pulled out of someone's words; the page fills them and waits. */
export const formFillSchema = z.strictObject({
  eventType: z.enum(EVENT_TYPES).optional(),
  date: z.string().max(10).optional(),
  budget: z.number().int().min(0).optional(),
  guests: z.number().int().min(0).optional(),
  venue: z.enum(VENUE_KINDS).optional(),
  startTime: z.string().max(5).optional(),
  notes: z.string().max(500).optional(),
});
export type FormFill = z.infer<typeof formFillSchema>;

/** One change to the plan, as core's what-if reads and applies it (tools/what-if). */
export const planChangeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('guests'), guests: z.number().int() }),
  z.strictObject({ kind: z.literal('budget'), budget: z.number().int() }),
  z.strictObject({ kind: z.literal('date'), date: z.string().max(10) }),
  z.strictObject({ kind: z.literal('start'), startTime: z.string().max(5) }),
  z.strictObject({
    kind: z.literal('move_block'),
    match: z.string().max(80),
    start: z.string().max(5),
  }),
  z.strictObject({
    kind: z.literal('end_block'),
    match: z.string().max(80),
    end: z.string().max(5),
  }),
  z.strictObject({ kind: z.literal('venue'), venue: z.enum(VENUE_KINDS) }),
  z.strictObject({
    kind: z.literal('line'),
    category: z.enum(BUDGET_CATEGORIES),
    amount: z.number().int().min(0),
  }),
]);

export const assistantActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('fill_form'), values: formFillSchema }),
  z.strictObject({ type: z.literal('open_tool'), tool: z.enum(TOOLKIT_TABS) }),
  z.strictObject({ type: z.literal('run_plan') }),
  /** Open the plan saved under this ID as the page's plan. */
  z.strictObject({ type: z.literal('open_plan'), planId: planIdSchema }),
  /** Apply this change to the page's plan, as an undoable edit named `label`. */
  z.strictObject({
    type: z.literal('apply_change'),
    change: planChangeSchema,
    label: z.string().trim().min(1).max(120),
  }),
]);
export type AssistantAction = z.infer<typeof assistantActionSchema>;

export const toolCardSchema = z.strictObject({
  title: lineSchema,
  lines: z.array(z.string().trim().min(1).max(400)).max(MAX_CARD_LINES),
  tone: z.enum(['ok', 'warn', 'risk']).optional(),
});
export type ToolCard = z.infer<typeof toolCardSchema>;

/** POST /api/assistant/chat */
export const assistantRequestSchema = z.strictObject({
  message: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_CHARS),
  history: z.array(turnSchema).max(MAX_ASSISTANT_HISTORY).default([]),
  context: assistantContextSchema.optional(),
});
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;
export type AssistantRequestInput = z.input<typeof assistantRequestSchema>;

export const assistantReplySchema = z.strictObject({
  reply: z.string().trim().min(1).max(MAX_ASSISTANT_REPLY_CHARS),
  tool: z.enum(ASSISTANT_TOOLS).optional(),
  card: toolCardSchema.optional(),
  action: assistantActionSchema.optional(),
  suggestions: z.array(z.string().trim().min(1).max(80)).max(MAX_SUGGESTIONS),
  /** Set when the answer opened, made or changed a saved plan (doors without a page). */
  planId: planIdSchema.optional(),
  /** The shield stopped the message; the reply explains why in plain words. */
  blocked: z.boolean().optional(),
  provenance: provenanceSchema,
});
export type AssistantReply = z.infer<typeof assistantReplySchema>;

/** POST /api/assistant/voice: a recorded question. */
export const voiceRequestSchema = z.strictObject({
  audio: z.string().min(16).max(MAX_VOICE_BASE64_CHARS),
  mime: z.enum(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg']),
  language: z.enum(VOICE_LANGUAGES).optional(),
  history: z.array(turnSchema).max(MAX_ASSISTANT_HISTORY).default([]),
  context: assistantContextSchema.optional(),
});
export type VoiceRequest = z.infer<typeof voiceRequestSchema>;
export type VoiceRequestInput = z.input<typeof voiceRequestSchema>;

export const voiceReplySchema = assistantReplySchema.extend({
  transcript: z.string().max(MAX_ASSISTANT_MESSAGE_CHARS),
  /** The reply spoken, base64 MP3; absent when speech could not be made. */
  audio: z.string().max(MAX_SPEECH_BASE64_CHARS).optional(),
});
export type VoiceReply = z.infer<typeof voiceReplySchema>;

/** POST /api/assistant/speak: read one reply aloud. */
export const speakRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(MAX_ASSISTANT_REPLY_CHARS),
  language: z.enum(VOICE_LANGUAGES).optional(),
});
export const speakReplySchema = z.strictObject({ audio: z.string().max(MAX_SPEECH_BASE64_CHARS) });

/** The assistant's routes below /api. */
export const ASSISTANT_ROUTES = {
  chat: '/assistant/chat',
  voice: '/assistant/voice',
  speak: '/assistant/speak',
  shield: '/shield',
  shieldTry: '/shield/try',
  arenaSolo: '/arena/solo',
} as const;

/** GET /api/shield and POST /api/shield/try */
export const SHIELD_CODES = ['injection', 'secret', 'impossible', 'off_topic', 'too_long'] as const;
export type ShieldCode = (typeof SHIELD_CODES)[number];
export const shieldReasonSchema = z.strictObject({
  code: z.enum(SHIELD_CODES),
  explanation: lineSchema,
});
export const shieldVerdictSchema = z.strictObject({
  allowed: z.boolean(),
  reasons: z.array(shieldReasonSchema).max(SHIELD_CODES.length),
});
export type ShieldVerdict = z.infer<typeof shieldVerdictSchema>;
export const shieldStatsSchema = z.strictObject({
  blocked: z.number().int().min(0),
  recent: z
    .array(
      z.strictObject({
        at: z.string().max(40),
        code: z.enum(SHIELD_CODES),
        explanation: lineSchema,
      }),
    )
    .max(10),
});
export type ShieldStats = z.infer<typeof shieldStatsSchema>;
export const shieldTryRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_CHARS),
});
/** POST /api/shield/try answers with the verdict and the counter after it. */
export const shieldTryReplySchema = z.strictObject({
  verdict: shieldVerdictSchema,
  stats: shieldStatsSchema,
});
export type ShieldTryReply = z.infer<typeof shieldTryReplySchema>;

/** POST /api/arena/solo: one plain prompt, no agents, no rules; the honest baseline. */
export const arenaRequestSchema = z.strictObject({ event: eventDetailsSchema });
export const arenaReplySchema = z.strictObject({
  plan: eventPlanSchema.optional(),
  /** Why there is no baseline plan (the model was not reachable or broke the format). */
  unavailable: lineSchema.optional(),
  provenance: provenanceSchema,
});
export type ArenaReply = z.infer<typeof arenaReplySchema>;
