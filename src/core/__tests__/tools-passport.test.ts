/**
 * Tests for the plan passport.
 *
 * Responsibility: canonical JSON sorts keys at every depth; the plan id is the SHA-256 Node
 * itself computes, stable under key order and changed by any edit; packing round-trips (Hindi
 * text included) and unpacking refuses oversized, malformed and wrongly shaped input as a Result;
 * the fresh check agrees with a fresh review. Boundary: pure apart from Web Crypto's digest.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../canonical-json.js';
import { reviewPlan, verdictFor } from '../planner/checks.js';
import { PLAN_AREAS } from '../schemas/planner.js';
import {
  MAX_PASSPORT_CHARS,
  type PassportData,
  decodePassport,
  encodePassport,
  passportChecks,
  planFingerprint,
} from '../tools/passport.js';
import { TODAY, eventOf, goodPlan } from './planner-fixtures.js';

const event = eventOf({ notes: 'शादी की तैयारी, vegetarian food' });
const data: PassportData = {
  v: 1,
  event,
  plan: goodPlan(event),
  verdict: 'approved',
  rounds: 1,
  resolved: 2,
  open: [],
  models: ['gemini-3.5-flash'],
  issuedOn: TODAY,
};

/** The same data with every object's keys in reverse insertion order. */
function reversedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversedKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([k, v]) => [k, reversedKeys(v)]),
  );
}

/** Base64url of any text, for hand-made bad passports. */
function pack(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

describe('canonicalJson', () => {
  it('sorts keys at every depth, keeps array order and drops undefined members', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }], u: undefined })).toBe(
      '{"a":[2,{"c":4,"d":3}],"b":1}',
    );
    expect(canonicalJson(reversedKeys(data))).toBe(canonicalJson(data));
    expect(canonicalJson([undefined, null, 'x'])).toBe('[null,null,"x"]');
    expect(JSON.parse(canonicalJson(data))).toEqual(data);
  });
});

describe('planFingerprint', () => {
  it('is FP- and the first 10 hex of the SHA-256 of the canonical JSON', async () => {
    const hex = createHash('sha256').update(canonicalJson(data), 'utf8').digest('hex');
    const id = await planFingerprint(data);
    expect(id).toBe(`FP-${hex.slice(0, 10).toUpperCase()}`);
    expect(id).toMatch(/^FP-[0-9A-F]{10}$/);
  });

  it('ignores key order and changes with any edit', async () => {
    const id = await planFingerprint(data);
    const reordered = decodePassport(encodePassport(data));
    expect(reordered.ok && (await planFingerprint(reordered.value))).toBe(id);
    expect(await planFingerprint({ ...data, rounds: 2 })).not.toBe(id);
  });
});

describe('encodePassport and decodePassport', () => {
  const packed = encodePassport(data);

  it('round-trips through URL-safe text, with or without a leading #', () => {
    expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(packed.length).toBeLessThan(MAX_PASSPORT_CHARS);
    expect(decodePassport(packed)).toEqual({ ok: true, value: data });
    expect(decodePassport(`#${packed}`)).toEqual({ ok: true, value: data });
  });

  it.each([
    ['empty', '', 'VALIDATION_FAILED'],
    ['not base64url', 'abc$%^', 'VALIDATION_FAILED'],
    ['a broken length', 'a', 'VALIDATION_FAILED'],
    ['not JSON', pack('plan for 50 people'), 'VALIDATION_FAILED'],
    ['the wrong shape', pack('{"v":2}'), 'VALIDATION_FAILED'],
    ['an extra key', pack(canonicalJson({ ...data, admin: true })), 'VALIDATION_FAILED'],
    ['too long', 'A'.repeat(MAX_PASSPORT_CHARS + 1), 'PAYLOAD_TOO_LARGE'],
  ])('refuses %s as an error result', (_label, text, code) => {
    const result = decodePassport(text);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(code);
      expect(result.error.message.length).toBeGreaterThan(10);
    }
  });

  it('refuses bytes that are not UTF-8', () => {
    const latin = btoa(String.fromCharCode(0xff, 0xfe, 0x7b)).replace(/\//g, '_');
    expect(latin).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodePassport(latin).ok).toBe(false);
  });
});

describe('passportChecks', () => {
  it('passes every area and the verdict for a clean plan', () => {
    const checks = passportChecks(data, TODAY);
    expect(checks.map((c) => c.area)).toEqual([...PLAN_AREAS, undefined]);
    expect(checks.every((c) => c.passed)).toBe(true);
  });

  it('agrees with a fresh review when the plan overspends', () => {
    const plan = {
      ...data.plan,
      budget: data.plan.budget.map((l) => ({ ...l, amount: l.amount * 3 })),
    };
    const broken = { ...data, plan };
    const issues = reviewPlan(event, plan, TODAY);
    const checks = passportChecks(broken, TODAY);
    for (const check of checks.slice(0, PLAN_AREAS.length)) {
      expect(check.passed).toBe(!issues.some((issue) => issue.area === check.area));
    }
    const budget = checks.find((c) => c.area === 'budget');
    expect(budget?.passed).toBe(false);
    expect(budget?.note).toContain(issues.find((i) => i.area === 'budget')?.message ?? '');
    const verdict = checks.at(-1);
    expect(verdict?.passed).toBe(verdictFor(issues) === 'approved');
  });

  it('flags a stored verdict a fresh review no longer gives', () => {
    const verdict = passportChecks({ ...data, verdict: 'send_back' }, TODAY).at(-1);
    expect(verdict).toMatchObject({ name: 'Verdict', passed: false });
    expect(verdict?.note).toContain('approves it');
  });
});
