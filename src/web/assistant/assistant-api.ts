/**
 * The assistant's client: ask by text, ask by voice, and have a reply read aloud.
 *
 * Responsibility: check each request against core's assistant contract before it leaves (a
 * question that is too long gets plain words instead of a server error) and each reply after it
 * arrives (lib/api.ts), on the routes core names (`ASSISTANT_ROUTES`, below /api). Boundary: the
 * only module in the widget that calls the server; it builds no prompts and keeps no state.
 */
import type { z } from 'zod';
import {
  ASSISTANT_ROUTES,
  type AssistantReply,
  type AssistantRequestInput,
  type VoiceLanguage,
  type VoiceReply,
  type VoiceRequestInput,
  assistantReplySchema,
  assistantRequestSchema,
  speakReplySchema,
  speakRequestSchema,
  voiceReplySchema,
  voiceRequestSchema,
} from '../../core/schemas/index.js';
import { type ApiResult, postJson } from '../lib/api.js';
import { TOO_LONG_QUESTION, VOICE_TOO_LONG } from './assistant-words.js';

const API_BASE = '/api';

export const ASSISTANT_PATHS = {
  chat: `${API_BASE}${ASSISTANT_ROUTES.chat}`,
  voice: `${API_BASE}${ASSISTANT_ROUTES.voice}`,
  speak: `${API_BASE}${ASSISTANT_ROUTES.speak}`,
} as const;

/** The status a request gets when it was refused before it left the browser. */
const NOT_SENT_STATUS = 0;

function notSent(message: string): ApiResult<never> {
  return { ok: false, error: { code: 'VALIDATION_FAILED', message, status: NOT_SENT_STATUS } };
}

/** Sends `payload` when it fits `request`, else returns `tooBig` without a request. */
function send<S extends z.ZodType>(
  path: string,
  checks: { readonly request: z.ZodType; readonly reply: S; readonly tooBig: string },
  payload: unknown,
  signal?: AbortSignal,
): Promise<ApiResult<z.output<S>>> {
  const parsed = checks.request.safeParse(payload);
  if (!parsed.success) return Promise.resolve(notSent(checks.tooBig));
  return postJson(path, checks.reply, parsed.data, signal);
}

/**
 * POST /api/assistant/chat: one typed question with the recent thread and the page's context.
 * @example
 * const answer = await askAssistant({ message: 'What can you do?', history: [] });
 */
export function askAssistant(
  request: AssistantRequestInput,
  signal?: AbortSignal,
): Promise<ApiResult<AssistantReply>> {
  return send(
    ASSISTANT_PATHS.chat,
    { request: assistantRequestSchema, reply: assistantReplySchema, tooBig: TOO_LONG_QUESTION },
    request,
    signal,
  );
}

/**
 * POST /api/assistant/voice: a recorded question (base64) answered like a typed one, plus what
 * was heard and the answer spoken.
 * @example
 * const answer = await askByVoice({ audio, mime: 'audio/webm', language: 'hi-IN', history: [] });
 */
export function askByVoice(
  request: VoiceRequestInput,
  signal?: AbortSignal,
): Promise<ApiResult<VoiceReply>> {
  return send(
    ASSISTANT_PATHS.voice,
    { request: voiceRequestSchema, reply: voiceReplySchema, tooBig: VOICE_TOO_LONG },
    request,
    signal,
  );
}

/**
 * POST /api/assistant/speak: one reply as base64 MP3.
 * @example
 * const spoken = await readAloud('Your plan is ready.', 'en-IN');
 */
export function readAloud(
  text: string,
  language: VoiceLanguage,
  signal?: AbortSignal,
): Promise<ApiResult<z.output<typeof speakReplySchema>>> {
  return send(
    ASSISTANT_PATHS.speak,
    { request: speakRequestSchema, reply: speakReplySchema, tooBig: TOO_LONG_QUESTION },
    { text, language },
    signal,
  );
}
