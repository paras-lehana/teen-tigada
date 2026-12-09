/**
 * What the server hid before text reached the AI, in plain words.
 *
 * Responsibility: turn core's redaction counts into one sentence for the "Why this?" panel.
 * Boundary: words only; core's privacy/redact.ts finds and replaces the identifiers.
 */
import type { RedactionCount, RedactionType } from '../../core/schemas/index.js';

/** Singular and plural names per identifier; a Record, so a new type is a compile error here. */
const REDACTION_NAMES: Readonly<Record<RedactionType, readonly [string, string]>> = {
  aadhaar: ['Aadhaar number', 'Aadhaar numbers'],
  pan: ['PAN', 'PANs'],
  phone: ['phone number', 'phone numbers'],
  email: ['email address', 'email addresses'],
  'bank-account': ['bank account number', 'bank account numbers'],
  ifsc: ['IFSC code', 'IFSC codes'],
  upi: ['UPI ID', 'UPI IDs'],
  card: ['card number', 'card numbers'],
};

export const NOTHING_HIDDEN = 'No personal numbers or addresses were found to hide.';

/**
 * One sentence naming what was hidden, or NOTHING_HIDDEN.
 * @example
 * redactionSentence([{ type: 'phone', count: 2 }]); // 'Hidden before the AI saw the text: 2 phone numbers.'
 */
export function redactionSentence(redactions: readonly RedactionCount[]): string {
  if (redactions.length === 0) return NOTHING_HIDDEN;
  const parts = redactions.map(({ type, count }) => {
    const [one, many] = REDACTION_NAMES[type];
    return `${String(count)} ${count === 1 ? one : many}`;
  });
  return `Hidden before the AI saw the text: ${parts.join(', ')}.`;
}
