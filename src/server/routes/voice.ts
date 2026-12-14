/**
 * POST /api/assistant/voice: speak to the assistant and hear it answer.
 *
 * Responsibility: mount before the API's 32 kB JSON parser with its own larger limit (a recording
 * is up to about 650 kB as base64), take the AI guards, transcribe the recording with Sarvam
 * (English, Hindi or a mix of both), answer the words through the shared brain, and read the
 * reply aloud. When speech cannot be made the written reply still comes back; when nothing was
 * heard the reply says so. Boundary: wiring only; the recording is never stored or logged.
 */
import express, { type Router } from 'express';
import {
  ASSISTANT_ROUTES,
  MAX_ASSISTANT_MESSAGE_CHARS,
  type VoiceReply,
  voiceRequestSchema,
} from '../../core/schemas/assistant.js';
import { appError } from '../../core/errors.js';
import { converse } from '../assistant/brain.js';
import { abortOnClose, sendError } from '../http/respond.js';
import { requireJson } from '../middleware/require-json.js';
import { validate } from '../middleware/validate.js';
import { speakableText } from '../voice/sarvam.js';
import { type AssistantRouteDeps, serverToday, memoryFrom, voiceLanguageFor } from './assistant.js';

/** 900,000 base64 characters plus the thread and the plan on the page. */
export const VOICE_BODY_LIMIT = '1200kb';

const NOTHING_HEARD: VoiceReply = {
  reply:
    'I could not hear any words in that recording. Please try again a little closer to the microphone.',
  suggestions: ['What can you do?'],
  transcript: '',
  provenance: { source: 'offline', reason: 'unavailable' },
};

/**
 * Mounts the voice route with its own body limit.
 * @example
 * registerVoiceRoute(api, { brain, voice, aiGuards, now: Date.now });
 */
export function registerVoiceRoute(router: Router, deps: AssistantRouteDeps): void {
  const { brain, voice } = deps;
  router.post(
    ASSISTANT_ROUTES.voice,
    ...deps.aiGuards,
    requireJson,
    express.json({ limit: VOICE_BODY_LIMIT }),
    validate(voiceRequestSchema, async (input, res) => {
      if (!voice.configured) {
        sendError(res, appError('UNAVAILABLE'));
        return;
      }
      const signal = abortOnClose(res);
      const audio = Uint8Array.from(Buffer.from(input.audio, 'base64'));
      const heard = await voice.transcribe(audio, input.mime, signal);
      if (!heard.ok) {
        sendError(res, appError('UPSTREAM_FAILURE', undefined, heard.error.hint));
        return;
      }
      const transcript = heard.value.trim().slice(0, MAX_ASSISTANT_MESSAGE_CHARS);
      if (transcript === '') {
        res.json(NOTHING_HEARD);
        return;
      }
      const { reply } = await converse(brain, {
        message: transcript,
        history: input.history,
        memory: memoryFrom(input.context),
        source: 'voice',
        today: serverToday(deps.now),
        signal,
      });
      const language = voiceLanguageFor(reply.reply, input.language);
      const spoken = await voice.speak(speakableText(reply.reply), language, signal);
      res.json({
        ...reply,
        transcript,
        ...(spoken.ok ? { audio: spoken.value } : {}),
      } satisfies VoiceReply);
    }),
  );
}
