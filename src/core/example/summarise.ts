/**
 * Example AI job "summarise": text in, a short JSON summary out (delete or adapt at 09:45).
 *
 * Responsibility: the pure halves of the pattern every AI feature follows: the prompt (the user's
 * text PII-redacted and nonce-fenced, the reply schema in the system rules), the code-side guard
 * (every number in the summary exists in the source) and the labelled deterministic offline twin
 * that answers when the model is off, slow or unfaithful. Boundary: pure; the server owns the
 * nonce, the model call, the cache and the timing.
 */
import { figuresGrounded } from '../genai/faithfulness.js';
import { wrapUntrusted } from '../genai/prompt-boundary.js';
import { type Prompt, buildPrompt } from '../genai/prompt.js';
import { redactPii } from '../privacy/redact.js';
import { type SummaryOutput, summaryOutputSchema } from '../schemas/api.js';
import type { Language } from '../schemas/common.js';
import {
  MAX_SUMMARY_HEADLINE_CHARS,
  MAX_SUMMARY_POINT_CHARS,
  MAX_SUMMARY_POINTS,
} from '../schemas/limits.js';
import { clipText } from '../text.js';

const SUMMARISE_RULES: readonly string[] = [
  `Task: summarise the text between the markers. "headline" is one line of at most ${MAX_SUMMARY_HEADLINE_CHARS} characters; "points" holds 1 to ${MAX_SUMMARY_POINTS} key points, most important first, each at most ${MAX_SUMMARY_POINT_CHARS} characters.`,
  'Use only what the text says. Copy every number exactly as written; add no number, name or fact of your own.',
  'Placeholders like [PHONE] or [EMAIL] stand for removed personal details: keep them as they are and never guess what they hid.',
];

/** Sentence ends (Latin and the Devanagari danda) and line breaks. */
const SENTENCE_BREAK = /(?<=[.!?।])\s+|\n+/u;
/** A word for scoring: letters, marks and digits in any script. */
const WORD = /[\p{L}\p{M}\p{N}]+/gu;
/** A sentence with no letter or digit (a lone bullet or dash) is not a sentence. */
const HAS_WORD = /[\p{L}\p{N}]/u;
/** Words shorter than this ("a", "is", "of") carry no topic. */
const MIN_KEYWORD_CHARS = 3;
/** Common English words that are long enough to pass the length filter but say nothing. */
const STOPWORDS: ReadonlySet<string> = new Set(
  'the and for are but not you all any can had her was one our out has have this that with they from will would there their what about which when your than then them these into also been were more some such only just over very'.split(
    ' ',
  ),
);
/** Shown when the text has no sentence at all (whitespace and markup only). */
const EMPTY_TEXT_NOTE = 'There was no text to summarise.';

/**
 * The model prompt for a summary. The text is redacted again here (defence in depth: the request
 * schema already redacts) and fenced with the per-request nonce.
 * @example
 * summarisePrompt('Call 9876543210 about the 3 invoices.', 'en', 'a1b2c3d4').user.includes('[PHONE]'); // true
 */
export function summarisePrompt(text: string, language: Language, nonce: string): Prompt {
  const fenced = wrapUntrusted('TEXT', redactPii(text).text, nonce);
  return buildPrompt(
    SUMMARISE_RULES,
    `Text to summarise:\n${fenced}`,
    summaryOutputSchema,
    language,
  );
}

/**
 * The guard a model summary must pass before it is shown: every figure it states is in the text.
 * @example
 * isSummaryFaithful({ headline: '3 invoices due', points: ['Pay 3 invoices'] }, 'The 3 invoices are due.'); // true
 * isSummaryFaithful({ headline: '4 invoices due', points: ['Pay them'] }, 'The 3 invoices are due.'); // false
 */
export function isSummaryFaithful(summary: SummaryOutput, sourceText: string): boolean {
  return figuresGrounded([summary.headline, ...summary.points], [redactPii(sourceText).text]);
}

function keywordsOf(sentence: string): string[] {
  return (sentence.toLowerCase().match(WORD) ?? []).filter(
    (word) => word.length >= MIN_KEYWORD_CHARS && !STOPWORDS.has(word),
  );
}

/**
 * The deterministic offline twin: the first sentence as the headline and the sentences that share
 * the most frequent words as key points, kept in reading order. Extractive, so it can never state
 * a number the text does not.
 * @example
 * summariseOffline('Rent is due on the 5th. The rent rises next year. Parking is free.');
 * // { headline: 'Rent is due on the 5th.', points: ['Rent is due on the 5th.', 'The rent rises next year.', 'Parking is free.'] }
 */
export function summariseOffline(text: string): SummaryOutput {
  const sentences = redactPii(text)
    .text.split(SENTENCE_BREAK)
    .map((sentence) => sentence.trim())
    .filter((sentence) => HAS_WORD.test(sentence));
  const [first] = sentences;
  if (first === undefined) return { headline: EMPTY_TEXT_NOTE, points: [EMPTY_TEXT_NOTE] };

  const frequency = new Map<string, number>();
  for (const word of sentences.flatMap(keywordsOf)) {
    frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const scored = sentences.map((sentence, index) => ({
    sentence,
    index,
    score: [...new Set(keywordsOf(sentence))].reduce(
      (sum, word) => sum + (frequency.get(word) ?? 0),
      0,
    ),
  }));
  // Highest score first, earlier sentence on a tie; then back to reading order.
  const chosen = [...scored]
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_SUMMARY_POINTS)
    .sort((a, b) => a.index - b.index);
  return {
    headline: clipText(first, MAX_SUMMARY_HEADLINE_CHARS),
    points: chosen.map(({ sentence }) => clipText(sentence, MAX_SUMMARY_POINT_CHARS)),
  };
}
