/**
 * How an assistant reply reads in a WhatsApp group.
 *
 * Responsibility: turn one assistant reply into WhatsApp text: who it answers, the reply, the
 * tool's card as a bold title with bullet lines, the saved plan's ID and website link, follow-ups that can be copied back into the
 * group as they are, and one italic line saying who answered (the model and its time, or the
 * offline rules). Also find the question in a group message: the group is the assistant's chat,
 * so every message with words is a question; a leading "Trishund" (or the old name "Tigada") or @-mention is taken off.
 * Boundary: pure text; no sending, no model.
 */
import { ASSISTANT_NAME } from '../../core/assistant/knowledge.js';
import { planLink } from '../../core/plans/plan-id.js';
import type { Provenance } from '../../core/schemas/api.js';
import type { AssistantReply } from '../../core/schemas/assistant.js';
import { MAX_ASSISTANT_MESSAGE_CHARS } from '../../core/schemas/assistant.js';

/**
 * "Trishund", "*Trishund AI*," or "hey trishund:" at the start, in Latin or Devanagari; the team's
 * old name for the assistant, "Tigada", still counts.
 */
const NAME_AT_START =
  /^\W*(?:(?:hey|hi|hello|ok|oye|arre|अरे|हे)\W+)?(?:trishund|trishundh|trisund|trishoond|त्रिशुंड|त्रिशुण्ड|त्रिसुंड|tigada|tigara|tigda|तिगाड़ा|तिगाडा|टिगाडा|तिगड़ा)(?![a-z])(?:\s+ai(?![a-z]))?[\s,:;!.?\-–—*]*/i;
/** WhatsApp writes an @-mention as "@" and the phone number: "@919876543210 plan a fest". */
const MENTIONS_AT_START = /^(?:\s*@\d{6,15}\b[\s,:;.\-–—]*)+/;
/** A letter or a digit in any script: a message of emoji or punctuation alone is a reaction. */
const HAS_WORDS = /[\p{L}\p{N}]/u;

/**
 * The question in a group message, with a leading @-mention and the assistant's name taken off;
 * undefined when it has no words (an emoji or a "👍" is a reaction, not a question). A message
 * that is only the name asks what it can do.
 * @example
 * questionIn('Trishund, plan a fest'); // 'plan a fest'
 * questionIn('lunch at 1?'); // 'lunch at 1?'
 * questionIn('👍'); // undefined
 */
export function questionIn(text: string): string | undefined {
  if (!HAS_WORDS.test(text)) return undefined;
  const unmentioned = text.replace(MENTIONS_AT_START, '');
  const named = NAME_AT_START.exec(unmentioned);
  const rest = named === null ? unmentioned : unmentioned.slice(named[0].length);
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
      : provenance.reason === 'not_needed'
        ? '_Opened by code; no AI needed._'
        : '_Answered by the built-in rules (the AI is resting)._';
  }
  const model = provenance.model ?? 'Gemini';
  return provenance.latencyMs === undefined
    ? `_Answered with ${model} (saved answer)._`
    : `_Answered with ${model} in ${seconds(provenance.latencyMs)}._`;
}

/** Where this plan carries on: its ID for the group and the link for the website. */
function savedLine(id: string): string {
  return `🔖 *Plan ID:* ${id}\nContinue on the website: ${planLink(id)}`;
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
 * groupText({ reply, askerName: 'Riya' }); // '*Trishund* → Riya\n…'
 */
export function groupText({ reply, askerName, transcript }: GroupAnswer): string {
  const parts = [`*${ASSISTANT_NAME}* → ${askerName === '' ? 'team' : askerName}`];
  if (transcript !== undefined) parts.push(`🎙️ _Heard:_ “${transcript}”`);
  parts.push(reply.reply);
  if (reply.card !== undefined) {
    const { title, lines, link } = reply.card;
    const source = link === undefined ? [] : [`${link.label}: ${link.url}`];
    parts.push([`*${title}*`, ...lines.map((line) => `• ${line}`), ...source].join('\n'));
  }
  if (reply.suggestions.length > 0) {
    parts.push(['Try next:', ...reply.suggestions.slice(0, 3).map((s) => `› ${s}`)].join('\n'));
  }
  if (reply.planId !== undefined) parts.push(savedLine(reply.planId));
  parts.push(provenanceLine(reply.provenance));
  return parts.join('\n\n');
}
