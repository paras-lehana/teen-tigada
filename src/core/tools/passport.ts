/**
 * Plan passport: a finished plan packed into a link anyone can verify without an account.
 *
 * Responsibility: the passport's shape (event, plan, verdict, rounds, what was resolved and left
 * open, the models that wrote it, the issue date), canonical JSON with sorted keys so the same
 * data always gives the same text, a short plan id from its SHA-256 (Web Crypto, in Node and the
 * browser alike), base64url packing for a URL fragment, a size-capped zod-validated unpacking,
 * and a fresh re-run of the Devil's Advocate's rules over the plan.
 * Boundary: pure apart from the digest, which is async Web Crypto; no Buffer, no network.
 */
import { z } from 'zod';
import { appError } from '../errors.js';
import { countOf } from '../format.js';
import { reviewPlan, verdictFor } from '../planner/checks.js';
import { type Result, err, ok } from '../result.js';
import { isoDateSchema, modelIdSchema } from '../schemas/common.js';
import {
  MAX_FIX_ROUNDS,
  MAX_PLAN_TEXT_CHARS,
  MAX_REVIEW_ISSUES,
  PLAN_AREAS,
  type PlanArea,
  REVIEW_VERDICTS,
  eventDetailsSchema,
  eventPlanSchema,
} from '../schemas/planner.js';

/** The longest packed passport accepted: a full plan packs to well under this. */
export const MAX_PASSPORT_CHARS = 12_000;
/** Models named on one passport: three agents, each with a fallback or two. */
export const MAX_PASSPORT_MODELS = 8;
/** Issues fixed across every round: at most a full review per round. */
const MAX_RESOLVED = MAX_REVIEW_ISSUES * (MAX_FIX_ROUNDS + 1);
const ID_HEX_CHARS = 10;
const HEX = 16;
const BYTE_HEX_CHARS = 2;
const BASE64URL = /^[A-Za-z0-9_-]*$/;
const BASE64_BLOCK = 4;

export const passportDataSchema = z.strictObject({
  v: z.literal(1),
  event: eventDetailsSchema,
  plan: eventPlanSchema,
  verdict: z.enum(REVIEW_VERDICTS),
  /** Reviews the plan went through: the first draft plus each fix round. */
  rounds: z
    .number()
    .int()
    .min(0)
    .max(MAX_FIX_ROUNDS + 1),
  resolved: z.number().int().min(0).max(MAX_RESOLVED),
  /** Issues still open, one line each. */
  open: z.array(z.string().trim().min(1).max(MAX_PLAN_TEXT_CHARS)).max(MAX_REVIEW_ISSUES),
  models: z.array(modelIdSchema).max(MAX_PASSPORT_MODELS),
  issuedOn: isoDateSchema,
});
export type PassportData = z.infer<typeof passportDataSchema>;

/** One line of a passport's fresh check. */
export interface PassportCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly note: string;
  /** The plan area a rule check covers; absent for the verdict check. */
  readonly area?: PlanArea;
}

/** JSON's own spelling of a value that is not an object or array ('null' where JSON has none). */
function scalarJson(value: unknown): string {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return 'null';
  }
  return JSON.stringify(value);
}

/**
 * JSON with every object's keys in sorted order, so equal data always gives equal text.
 * Undefined object members are dropped, as JSON.stringify drops them.
 * @example
 * canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }); // '{"a":[2,{"c":4,"d":3}],"b":1}'
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item: unknown) => canonicalJson(item)).join(',')}]`;
  }
  if (value === null || typeof value !== 'object') return scalarJson(value);
  const members = Object.entries(value)
    .filter(([, member]) => member !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, member]) => `${JSON.stringify(key)}:${canonicalJson(member)}`);
  return `{${members.join(',')}}`;
}

/**
 * The plan's short id: 'TT-' and the first 10 hex characters of the SHA-256 of its canonical
 * JSON, upper case. Equal data gives an equal id in Node and in the browser.
 * @example
 * await planId(data); // 'TT-3F9A0C12BE'
 */
export async function planId(data: PassportData): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(data));
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(digest, (byte) => byte.toString(HEX).padStart(BYTE_HEX_CHARS, '0')).join(
    '',
  );
  return `TT-${hex.slice(0, ID_HEX_CHARS).toUpperCase()}`;
}

/**
 * The passport as base64url text (canonical JSON in UTF-8, no padding), safe in a URL fragment.
 * @example
 * `/passport#${encodePassport(data)}`;
 */
export function encodePassport(data: PassportData): string {
  const bytes = new TextEncoder().encode(canonicalJson(data));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Base64url text back to its UTF-8 string; throws on bad characters or bad UTF-8. */
function base64UrlToText(packed: string): string {
  const padded = packed.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((BASE64_BLOCK - (padded.length % BASE64_BLOCK)) % BASE64_BLOCK);
  const binary = atob(`${padded}${padding}`);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

const NOT_A_PASSPORT = 'This link does not hold a readable plan passport.';

/**
 * Unpacks and validates a passport (a leading '#' is allowed). Too long, not base64url, not
 * JSON or not a valid plan → an error result, never a throw.
 * @example
 * decodePassport(encodePassport(data)); // { ok: true, value: data }
 */
export function decodePassport(text: string): Result<PassportData> {
  const packed = text.trim().replace(/^#/, '');
  if (packed.length > MAX_PASSPORT_CHARS) {
    return err(appError('PAYLOAD_TOO_LARGE', 'This passport is too long to be a real plan.'));
  }
  if (packed === '' || !BASE64URL.test(packed)) {
    return err(appError('VALIDATION_FAILED', NOT_A_PASSPORT));
  }
  let json: unknown;
  try {
    json = JSON.parse(base64UrlToText(packed));
  } catch {
    return err(appError('VALIDATION_FAILED', NOT_A_PASSPORT, 'passport: not base64url JSON'));
  }
  const parsed = passportDataSchema.safeParse(json);
  return parsed.success
    ? ok(parsed.data)
    : err(appError('VALIDATION_FAILED', NOT_A_PASSPORT, 'passport: schema mismatch'));
}

const AREA_NAMES: Readonly<Record<PlanArea, string>> = {
  schedule: 'Schedule rules',
  budget: 'Budget rules',
  checklist: 'Checklist rules',
};

/**
 * Re-runs every tested rule over the passport's plan as of `today`: one line per plan area, then
 * whether the stored verdict still holds. A task that was on time when the passport was issued
 * can be late today, so a later check may differ.
 * @example
 * passportChecks(data, '2026-12-14').every((c) => c.passed); // true for a clean plan
 */
export function passportChecks(data: PassportData, today: string): PassportCheck[] {
  const issues = reviewPlan(data.event, data.plan, today);
  const areaChecks = PLAN_AREAS.map((area): PassportCheck => {
    const found = issues.filter((issue) => issue.area === area);
    const first = found[0];
    return {
      name: AREA_NAMES[area],
      area,
      passed: first === undefined,
      note:
        first === undefined
          ? `Every ${area} rule passes today.`
          : `${countOf(found.length, 'problem')}: ${first.message}`,
    };
  });
  const fresh = verdictFor(issues);
  const holds = fresh === data.verdict;
  const verdictNote = holds
    ? 'A fresh review today gives the same verdict.'
    : `The passport says ${data.verdict === 'approved' ? 'approved' : 'sent back'}, but a fresh review today ${fresh === 'approved' ? 'approves it' : 'sends it back'}.`;
  return [...areaChecks, { name: 'Verdict', passed: holds, note: verdictNote }];
}
