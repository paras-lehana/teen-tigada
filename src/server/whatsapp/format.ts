/**
 * How an assistant reply reads in a WhatsApp group.
 *
 * Responsibility: turn one assistant reply into WhatsApp text: who it answers, the reply, the
 * tool's card as a bold title with bullet lines, follow-ups written so they can be copied back
 * into the group (each starts with the assistant's name), and one italic line saying who
 * answered (the model and its time, or the offline rules). Also find the question in a group
 * message: it must start with the assistant's name, or reply to the assistant's own message.
 * Boundary: pure text; no sending, no model.
 */
import { ASSISTANT_NAME } from '../../core/assistant/knowledge.js';
import type { Provenance } from '../../core/schemas/api.js';
import type { AssistantReply } from '../../core/schemas/assistant.js';
import { MAX_ASSISTANT_MESSAGE_CHARS } from '../../core/schemas/assistant.js';

/** "Tigada", "@Tigada", "*Tigada*," or "hey tigada:" at the start, in Latin or Devanagari. */
const NAME_AT_START =
  /^\W*(?:(?:hey|hi|hello|ok|oye|arre|अरे|हे)\W+)?(?:tigada|tigara|tigda|तिगाड़ा|तिगाडा|टिगाडा|तिगड़ा)(?![a-z])[\s,:;!.?\-–—*]*/i;

/**
 * The question in a group message (the name taken off), or undefined when it is not for the
 * assistant. A bare "Tigada" asks what it can do.
 * @example
 * questionIn('Tigada, plan a fest', false); // 'plan a fest'
 * questionIn('lunch at 1?', false); // undefined
 */
export function questionIn(text: string, repliesToAssistant: boolean): string | undefined {
  const named = NAME_AT_START.exec(text);
  if (named === null && !repliesToAssistant) return undefined;
  const rest = named === null ? text : text.slice(named[0].length);
  const question = rest.trim().slice(0, MAX_ASSISTANT_MESSAGE_CHARS);
  return question === '' ? 'What can you do?' : question;
}

function seconds(latencyMs: number): string {
  return `${(latencyMs / 1000).toFixed(1)} s`;
}

/** One italic line naming who answered. */
export function provenanceLine(provenance: Provenance): string {
  if (provenance.source === 'offline') {
    return provenance.reason === 'rejected'
      ? '_Stopped by the shield before any AI saw it._'
      : '_Answered by the built-in rules (the AI is resting)._';
  }
  const model = provenance.model ?? 'Gemini';
  return provenance.latencyMs === undefined
    ? `_Answered with ${model} (saved answer)._`
    : `_Answered with ${model} in ${seconds(provenance.latencyMs)}._`;
}

/** A follow-up the reader can copy back into the group as it is. */
function followUp(suggestion: string): string {
  return NAME_AT_START.test(suggestion) ? suggestion : `${ASSISTANT_NAME} ${suggestion}`;
}

export interface GroupAnswer {
  readonly reply: AssistantReply;
  readonly askerName: string;
  /** What a voice note said, shown so the asker can see what was heard. */
  readonly transcript?: string;
}

/**
 * The WhatsApp text for one answer.
 * @example
 * groupText({ reply, askerName: 'Riya' }); // '*Tigada* → Riya\n…'
 */
export function groupText({ reply, askerName, transcript }: GroupAnswer): string {
  const parts = [`*${ASSISTANT_NAME}* → ${askerName === '' ? 'team' : askerName}`];
  if (transcript !== undefined) parts.push(`🎙️ _Heard:_ “${transcript}”`);
  parts.push(reply.reply);
  if (reply.card !== undefined) {
    parts.push(
      [`*${reply.card.title}*`, ...reply.card.lines.map((line) => `• ${line}`)].join('\n'),
    );
  }
  if (reply.suggestions.length > 0) {
    parts.push(
      ['Try next:', ...reply.suggestions.slice(0, 3).map((s) => `› ${followUp(s)}`)].join('\n'),
    );
  }
  parts.push(provenanceLine(reply.provenance));
  return parts.join('\n\n');
}
