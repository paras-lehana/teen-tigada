/**
 * The chat thread: the messages on screen, kept in sessionStorage for the tab.
 *
 * Responsibility: one zod shape per message (the reader's question, Trishund's answer with the
 * reader's 👍/👎 and a note on what the page did, or a polite error), read back through that
 * shape (anything else is dropped), capped at the last 30 messages, and the last 12 turns as
 * the history a question carries. Boundary: storage can be blocked, so every access is inside
 * try/catch; spoken audio is never stored (it is played once and dropped).
 */
import { z } from 'zod';
import { STORAGE_PREFIX } from '../../core/product.js';
import {
  type AssistantTurn,
  MAX_ASSISTANT_HISTORY,
  MAX_ASSISTANT_MESSAGE_CHARS,
  MAX_ASSISTANT_REPLY_CHARS,
  MAX_ID_CHARS,
  assistantReplySchema,
} from '../../core/schemas/index.js';

export const THREAD_STORAGE_KEY = `${STORAGE_PREFIX}:assistant-thread`;
export const MAX_THREAD_MESSAGES = 30;
const MAX_NOTE_CHARS = 300;

const idSchema = z.string().min(1).max(MAX_ID_CHARS);

const userMessageSchema = z.strictObject({
  id: idSchema,
  role: z.literal('user'),
  text: z.string().min(1).max(MAX_ASSISTANT_MESSAGE_CHARS),
  via: z.enum(['text', 'voice']),
});

const assistantMessageSchema = z.strictObject({
  id: idSchema,
  role: z.literal('assistant'),
  reply: assistantReplySchema,
  vote: z.enum(['up', 'down']).optional(),
  /** What the page did with the reply's action ("I filled the form …"). */
  note: z.string().max(MAX_NOTE_CHARS).optional(),
});

const errorMessageSchema = z.strictObject({
  id: idSchema,
  role: z.literal('error'),
  text: z.string().min(1).max(MAX_NOTE_CHARS),
});

export const chatMessageSchema = z.discriminatedUnion('role', [
  userMessageSchema,
  assistantMessageSchema,
  errorMessageSchema,
]);
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type UserMessage = z.infer<typeof userMessageSchema>;
export type AssistantMessage = z.infer<typeof assistantMessageSchema>;
export type Vote = NonNullable<AssistantMessage['vote']>;

const threadSchema = z.array(chatMessageSchema).max(MAX_THREAD_MESSAGES);

let sequence = 0;

/**
 * A fresh message id, unique within the tab.
 * @example
 * newMessageId(); // 'm-lq2x8a-1'
 */
export function newMessageId(): string {
  sequence += 1;
  return `m-${Date.now().toString(36)}-${sequence.toString(36)}`;
}

/**
 * The last 30 messages, oldest first.
 * @example
 * capThread([...thread, next]).length <= 30; // true
 */
export function capThread(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.slice(-MAX_THREAD_MESSAGES);
}

/**
 * The thread saved in this tab, or an empty one when there is none, it is broken or storage is
 * blocked.
 * @example
 * readThread(); // [] on a first visit
 */
export function readThread(): ChatMessage[] {
  try {
    const raw = window.sessionStorage.getItem(THREAD_STORAGE_KEY);
    if (raw === null) return [];
    const parsed = threadSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/**
 * Saves the thread for this tab; an empty thread clears it.
 * @example
 * saveThread([]);
 */
export function saveThread(messages: readonly ChatMessage[]): void {
  try {
    if (messages.length === 0) window.sessionStorage.removeItem(THREAD_STORAGE_KEY);
    else window.sessionStorage.setItem(THREAD_STORAGE_KEY, JSON.stringify(capThread(messages)));
  } catch {
    // Blocked storage: the thread lasts until the page is closed or reloaded.
  }
}

function turnOf(message: ChatMessage): AssistantTurn | undefined {
  if (message.role === 'user') return { role: 'user', text: message.text };
  if (message.role === 'assistant') {
    return { role: 'assistant', text: message.reply.reply.slice(0, MAX_ASSISTANT_REPLY_CHARS) };
  }
  return undefined;
}

/**
 * The turns a new question carries: the last 12 questions and answers (errors left out).
 * @example
 * historyOf(thread).length <= 12; // true
 */
export function historyOf(messages: readonly ChatMessage[]): AssistantTurn[] {
  return messages
    .flatMap((message) => {
      const turn = turnOf(message);
      return turn === undefined || turn.text.trim() === '' ? [] : [turn];
    })
    .slice(-MAX_ASSISTANT_HISTORY);
}
