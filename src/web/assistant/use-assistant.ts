/**
 * The assistant's conversation: one brain for typed and spoken questions.
 *
 * Responsibility: keep the thread (sessionStorage, last 30 messages), send each question with
 * the last 12 turns and the page's context, show the answer with what its action did, play a
 * spoken answer, turn a failure into a polite message with a retry (429 gets its own words),
 * keep the reader's 👍/👎, and start a new chat. One question at a time; a newer one or a new
 * chat aborts the one in flight. Boundary: requests are assistant-api.ts's, the page effects
 * use-reply-actions.ts's; the markup is the panel's.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ok } from '../../core/result.js';
import type {
  AssistantAction,
  AssistantContext,
  AssistantReply,
  AssistantTurn,
  VoiceLanguage,
} from '../../core/schemas/index.js';
import type { ApiError, ApiResult } from '../lib/api.js';
import { askAssistant, askByVoice } from './assistant-api.js';
import { TOO_MANY_QUESTIONS } from './assistant-words.js';
import { playSpeech, stopSpeech } from './voice/audio.js';
import {
  type ChatMessage,
  type Vote,
  capThread,
  historyOf,
  newMessageId,
  readThread,
  saveThread,
} from './thread.js';
import type { VoiceClip } from './voice/voice.js';

export interface AssistantOptions {
  /** What the page shows now (read when a question is sent). */
  readonly context: () => AssistantContext;
  readonly language: VoiceLanguage;
  /** Carries out a reply's action; returns the line to show under the reply. */
  readonly applyAction: (action: AssistantAction | undefined) => string | undefined;
}

export interface AssistantController {
  readonly messages: readonly ChatMessage[];
  readonly busy: boolean;
  /** True when the last question failed and can be sent again. */
  readonly canRetry: boolean;
  readonly ask: (text: string) => void;
  readonly askVoice: (clip: VoiceClip) => void;
  readonly retry: () => void;
  readonly vote: (id: string, vote: Vote) => void;
  readonly newChat: () => void;
}

type Pending =
  | { readonly kind: 'text'; readonly text: string; readonly history: AssistantTurn[] }
  | { readonly kind: 'voice'; readonly clip: VoiceClip; readonly history: AssistantTurn[] };

interface Answer {
  readonly reply: AssistantReply;
  /** What the voice service heard (voice questions only). */
  readonly heard?: string;
  readonly audio?: string;
}

const HTTP_TOO_MANY = 429;
const MAX_ERROR_CHARS = 300;

async function requestAnswer(
  pending: Pending,
  options: AssistantOptions,
  signal: AbortSignal,
): Promise<ApiResult<Answer>> {
  const base = { history: pending.history, context: options.context() };
  if (pending.kind === 'text') {
    const result = await askAssistant({ ...base, message: pending.text }, signal);
    return result.ok ? ok({ reply: result.value }) : result;
  }
  const result = await askByVoice({ ...base, ...pending.clip, language: options.language }, signal);
  if (!result.ok) return result;
  const { transcript, audio, ...reply } = result.value;
  return ok({ reply, heard: transcript, ...(audio === undefined ? {} : { audio }) });
}

function errorWords(error: ApiError): string {
  const tooMany = error.status === HTTP_TOO_MANY || error.code === 'RATE_LIMITED';
  return (tooMany ? TOO_MANY_QUESTIONS : error.message).slice(0, MAX_ERROR_CHARS);
}

function withVote(message: ChatMessage, id: string, vote: Vote): ChatMessage {
  if (message.id !== id || message.role !== 'assistant') return message;
  if (message.vote !== vote) return { ...message, vote };
  const { vote: _cleared, ...rest } = message;
  return rest;
}

/**
 * The conversation and its actions.
 * @example
 * const assistant = useAssistant({ context, language: 'en-IN', applyAction });
 */
export function useAssistant(options: AssistantOptions): AssistantController {
  const [messages, setMessages] = useState<ChatMessage[]>(readThread);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Pending | null>(null);
  const latest = useRef({ messages, options });
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    latest.current = { messages, options };
    saveThread(messages);
  });
  useEffect(() => () => inFlight.current?.abort(), []);

  const append = useCallback((added: readonly ChatMessage[]) => {
    setMessages((current) => capThread([...current, ...added]));
  }, []);

  const run = useCallback(
    async (pending: Pending) => {
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      setBusy(true);
      setFailed(null);
      const current = latest.current.options;
      const result = await requestAnswer(pending, current, controller.signal);
      if (controller.signal.aborted) return;
      inFlight.current = null;
      setBusy(false);
      if (!result.ok) {
        append([{ id: newMessageId(), role: 'error', text: errorWords(result.error) }]);
        setFailed(pending);
        return;
      }
      const { reply, heard, audio } = result.value;
      const note = current.applyAction(reply.action);
      const said: ChatMessage[] =
        heard === undefined || heard.trim() === ''
          ? []
          : [{ id: newMessageId(), role: 'user', text: heard.trim(), via: 'voice' }];
      append([
        ...said,
        { id: newMessageId(), role: 'assistant', reply, ...(note === undefined ? {} : { note }) },
      ]);
      if (audio !== undefined) playSpeech(audio);
    },
    [append],
  );

  const ask = useCallback(
    (text: string) => {
      const message = text.trim();
      if (message === '') return;
      const history = historyOf(latest.current.messages);
      append([{ id: newMessageId(), role: 'user', text: message, via: 'text' }]);
      void run({ kind: 'text', text: message, history });
    },
    [append, run],
  );

  const askVoice = useCallback(
    (clip: VoiceClip) => {
      void run({ kind: 'voice', clip, history: historyOf(latest.current.messages) });
    },
    [run],
  );

  const retry = useCallback(() => {
    if (failed === null) return;
    setMessages((current) => (current.at(-1)?.role === 'error' ? current.slice(0, -1) : current));
    void run(failed);
  }, [failed, run]);

  const vote = useCallback((id: string, choice: Vote) => {
    setMessages((current) => current.map((message) => withVote(message, id, choice)));
  }, []);

  const newChat = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    stopSpeech();
    setMessages([]);
    setBusy(false);
    setFailed(null);
  }, []);

  const canRetry = failed !== null && !busy && messages.at(-1)?.role === 'error';
  return { messages, busy, canRetry, ask, askVoice, retry, vote, newChat };
}
