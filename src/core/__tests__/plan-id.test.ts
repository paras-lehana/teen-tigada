/**
 * Tests for plan IDs and what a message with one asks.
 *
 * Responsibility: an ID is made only of letters and digits nobody mixes up, is read back from any
 * spelling, a link or a forwarded message, and is never seen in ordinary words; the words beside
 * it are a request only when they ask for something. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { PLAN_KEEP_DAYS, keptUntil, planIdSchema } from '../plans/plan-contracts.js';
import {
  EXAMPLE_PLAN_ID,
  continueMessage,
  planIdFrom,
  planIdIn,
  planLink,
  requestBeside,
} from '../plans/plan-id.js';
import { addDaysIso } from '../dates.js';

describe('planIdFrom', () => {
  it('writes ids the schema and the reader accept', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const id = planIdFrom(Uint8Array.from({ length: 8 }, (_, i) => (seed * 37 + i * 91) % 256));
      if (id === undefined) continue;
      expect(id).not.toMatch(/[01ILOU]/);
      expect(planIdSchema.parse(id)).toBe(id);
      expect(planIdIn(id.toLowerCase())).toBe(id);
    }
  });

  it('refuses too few bytes and an id with no digit in it', () => {
    expect(planIdFrom(new Uint8Array(4).fill(1))).toBeUndefined();
    expect(planIdFrom(new Uint8Array(8).fill(10))).toBeUndefined();
  });
});

describe('planIdIn', () => {
  it.each([
    'TT-7K4M-92QX',
    'tt-7k4m-92qx',
    'TT 7K4M 92QX',
    'tt7k4m92qx',
    'continue plan tt-7k4m 92qx please',
    planLink('TT-7K4M-92QX'),
    continueMessage('TT-7K4M-92QX', 'College fest, Thu, 28 Jan 2027'),
  ])('reads %s', (text) => {
    expect(planIdIn(text)).toBe(EXAMPLE_PLAN_ID);
  });

  it.each([
    '',
    'TT cars that race',
    'plan a fest for 300',
    'FP-07B41071ED',
    'TT-7K4M-92Q',
    'attn 7k4m92qx',
  ])('finds none in "%s"', (text) => {
    expect(planIdIn(text)).toBeUndefined();
  });
});

describe('requestBeside', () => {
  it.each([
    ['TT-7K4M-92QX', ''],
    ['Trishund, open plan TT-7K4M-92QX', ''],
    ['Trishund AI, open plan TT-7K4M-92QX', ''],
    ['Tigada, open plan TT-7K4M-92QX', ''],
    ['plan TT-7K4M-92QX kholo', ''],
    ['please continue with TT-7K4M-92QX on WhatsApp.', ''],
    [continueMessage('TT-7K4M-92QX', 'College fest, 300 guests'), ''],
    ['TT-7K4M-92QX 50 more guests', '50 more guests'],
    ['TT-7K4M-92QX: what if it rains?', 'what if it rains?'],
    ['no id here', ''],
  ])('"%s" asks "%s"', (text, asks) => {
    expect(requestBeside(text)).toBe(asks);
  });
});

describe('keptUntil', () => {
  it('counts from the event, not from the save', () => {
    expect(keptUntil('2027-01-28')).toBe(addDaysIso('2027-01-28', PLAN_KEEP_DAYS));
  });
});
