/**
 * Tests for privacy/redact.ts: Indian PII redaction before any model call or cache key.
 *
 * Responsibility: each identifier becomes its typed placeholder and is counted, whether its
 * digits are ASCII, Devanagari or full width; the Luhn check separates cards from other digit
 * runs; amounts, ages, times and distances survive untouched. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { passesLuhn, redactPii } from '../privacy/redact.js';

describe('redactPii', () => {
  it.each([
    ['call 9876543210 now', 'call [PHONE] now'],
    ['call +91 98765 43210 now', 'call [PHONE] now'],
    ['call +91-9876543210 now', 'call [PHONE] now'],
    ['call 09876543210 now', 'call [PHONE] now'],
    ['मेरा नंबर ९८७६५४३२१० है', 'मेरा नंबर [PHONE] है'],
    ['call ９８７６５４３２１０', 'call [PHONE]'],
    ['mail riya@example.com or pay riya@okaxis', 'mail [EMAIL] or pay [UPI]'],
    ['Aadhaar 2345 6789 0123', 'Aadhaar [AADHAAR]'],
    ['PAN ABCDE1234F', 'PAN [PAN]'],
    ['IFSC HDFC0001234', 'IFSC [IFSC]'],
    ['A/C no: 123456789012 at the bank', 'A/C no: [BANK_ACCOUNT] at the bank'],
    ['account number 987654321', 'account number [BANK_ACCOUNT]'],
    ['card 4111 1111 1111 1111', 'card [CARD]'],
    ['card 4111-1111-1111-1111', 'card [CARD]'],
  ])('redacts %j', (text, expected) => expect(redactPii(text).text).toBe(expected));

  it('redacts a card only when the Luhn check passes, and an account only next to a keyword', () => {
    expect(redactPii('ref 4111 1111 1111 1112').text).not.toContain('[CARD]');
    expect(redactPii('Total 123456789 rupees').text).toBe('Total 123456789 rupees');
  });

  it.each([
    ['4111111111111111', true],
    ['4111111111111112', false],
    ['79927398713', true],
    ['0', true],
  ])('passesLuhn(%s) is %s', (digits, expected) => expect(passesLuhn(digits)).toBe(expected));

  it('keeps what a person states: ages, times, distances, amounts and Devanagari amounts', () => {
    const text = 'Age 8, bus at 7:15, 12 km, ₹1,50,000 fees, ₹२,५०० deposit, invoice 2026-12-09';
    const kept = redactPii(text);
    expect(kept.text).toBe(
      'Age 8, bus at 7:15, 12 km, ₹1,50,000 fees, ₹2,500 deposit, invoice 2026-12-09',
    );
    expect(kept.redactions).toEqual([]);
  });

  it('counts identifiers of one type together, in the stable type order', () => {
    expect(redactPii('a@b.in, 9876543210 or 9123456789').redactions).toEqual([
      { type: 'phone', count: 2 },
      { type: 'email', count: 1 },
    ]);
  });

  it('is idempotent: redacting redacted text changes nothing', () => {
    const once = redactPii('9876543210 a@b.in ABCDE1234F').text;
    expect(redactPii(once)).toEqual({ text: once, redactions: [] });
  });
});
