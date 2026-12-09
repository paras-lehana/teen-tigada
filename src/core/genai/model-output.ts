/**
 * Model output: from a zod contract to the prompt's JSON Schema, and from the reply text back to
 * a typed value.
 *
 * Responsibility: convert a contract into the JSON Schema dialect Gemini's OpenAI-compatible
 * endpoint accepts (minus `$schema`, `additionalProperties`, `minItems`, `maxItems`, which zod
 * enforces after the call); then strip a markdown fence, parse, clean every string like user
 * text, validate, and retry once with blank strings dropped (models without constrained decoding
 * send `""` for optional fields). Boundary: pure; a failure carries a fixed hint, never the reply.
 */
import { z } from 'zod';
import { appError } from '../errors.js';
import { type Result, err, ok } from '../result.js';
import { sanitizeUserText } from '../text.js';

/** Keys removed at every depth of the generated schema. */
const UNSUPPORTED_KEYS: ReadonlySet<string> = new Set([
  '$schema',
  'additionalProperties',
  'minItems',
  'maxItems',
]);

/** An opening fence (with an optional language tag) and a closing fence. */
const OPENING_FENCE = /^```[a-z]*\s*/i;
const CLOSING_FENCE = /\s*```$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripValue);
  return isRecord(value) ? stripRecord(value) : value;
}

function stripRecord(value: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (!UNSUPPORTED_KEYS.has(key)) cleaned[key] = stripValue(child);
  }
  return cleaned;
}

/**
 * The JSON Schema to embed in a model request for a zod contract.
 * @example
 * JSON.stringify(toModelJsonSchema(summaryOutputSchema)).includes('maxItems'); // false
 */
export function toModelJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return stripRecord(z.toJSONSchema(schema, { unrepresentable: 'any' }));
}

/**
 * The reply without a surrounding markdown fence; when prose surrounds the object, the span from
 * the first `{` to the last `}`.
 * @example
 * stripCodeFences('```json\n{"a":1}\n```'); // '{"a":1}'
 * stripCodeFences('Here you go: {"a":1} Thanks'); // '{"a":1}'
 */
export function stripCodeFences(text: string): string {
  const unfenced = text.trim().replace(OPENING_FENCE, '').replace(CLOSING_FENCE, '');
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  const wrapped = unfenced.startsWith('{') || unfenced.startsWith('[');
  return wrapped || start < 0 || end < start ? unfenced : unfenced.slice(start, end + 1);
}

/**
 * Removes blank strings from objects (the property) and arrays (the item), recursively.
 * @example
 * dropBlankStrings({ title: '', points: ['a', ' '] }); // { points: ['a'] }
 */
export function dropBlankStrings(value: unknown): unknown {
  const isBlank = (item: unknown): boolean => typeof item === 'string' && item.trim() === '';
  if (Array.isArray(value)) return value.filter((item) => !isBlank(item)).map(dropBlankStrings);
  if (!isRecord(value)) return value;
  const kept = Object.entries(value).filter(([, item]) => !isBlank(item));
  return Object.fromEntries(kept.map(([key, item]) => [key, dropBlankStrings(item)]));
}

/**
 * Every string in a parsed reply, cleaned like user text (the schema caps the length).
 * @example
 * cleanModelStrings({ points: ['Ship\u{202E} today'] }); // { points: ['Ship today'] }
 */
export function cleanModelStrings(value: unknown): unknown {
  if (typeof value === 'string') return sanitizeUserText(value, value.length);
  if (Array.isArray(value)) return value.map(cleanModelStrings);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, cleanModelStrings(item)]),
  );
}

/**
 * Parses model JSON (a fence or surrounding prose is tolerated) and validates it; a blank
 * optional field is rescued by the second pass, a blank required one still fails.
 * @example
 * parseModelJson('```json\n{"answer":"yes"}\n```', z.object({ answer: z.string() })); // ok
 */
export function parseModelJson<T>(text: string, schema: z.ZodType<T>): Result<T> {
  let raw: unknown;
  try {
    raw = cleanModelStrings(JSON.parse(stripCodeFences(text)));
  } catch {
    return err(appError('UPSTREAM_FAILURE', undefined, 'model output is not JSON'));
  }
  const parsed = schema.safeParse(raw);
  const retried = parsed.success ? parsed : schema.safeParse(dropBlankStrings(raw));
  return retried.success
    ? ok(retried.data)
    : err(appError('UPSTREAM_FAILURE', undefined, 'model output failed schema validation'));
}
