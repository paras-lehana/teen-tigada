/**
 * The typed client for the server's API.
 *
 * Responsibility: call relative `/api` paths on the same origin, check every reply against
 * core's zod contract, and turn every failure (no network, an error status, an off-contract
 * body) into an ApiError whose message a reader can act on. Boundary: the only module in the
 * web app that calls `fetch`; feature clients (src/web/example/api.ts) build on `getJson` and
 * `postJson` and never parse a reply themselves.
 */
import type { z } from 'zod';
import type { ErrorCode } from '../../core/errors.js';
import type { Result } from '../../core/result.js';
import {
  errorResponseSchema,
  type HealthResponse,
  healthResponseSchema,
} from '../../core/schemas/index.js';

/** A failure the UI can show: a known code, words for the reader, and where it happened. */
export interface ApiError {
  readonly code: ErrorCode;
  readonly message: string;
  /** HTTP status, or NETWORK_STATUS when the request never reached the server. */
  readonly status: number;
}

export type ApiResult<T> = Result<T, ApiError>;

/** Shell routes the web calls; feature routes keep their path beside their client. */
export const API_PATHS = {
  health: '/api/health',
} as const;

/** The status a request gets when it never reached the server (offline, DNS, aborted). */
export const NETWORK_STATUS = 0;
export const NETWORK_ERROR_MESSAGE =
  'We could not reach the server. Check your connection and try again.';
export const UNREADABLE_RESPONSE_MESSAGE =
  'The server sent a reply we could not read. Please try again in a moment.';

const JSON_HEADERS = { Accept: 'application/json' } as const;

function failure(code: ErrorCode, message: string, status: number): ApiResult<never> {
  return { ok: false, error: { code, message, status } };
}

/** Sends one request and reads the reply as `schema`, or as the server's error envelope. */
async function request<S extends z.ZodType>(
  path: string,
  schema: S,
  init: RequestInit,
): Promise<ApiResult<z.output<S>>> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: 'same-origin', ...init });
  } catch {
    // Offline, DNS, or a request aborted by a newer one (whose answer is dropped anyway).
    return failure('UNAVAILABLE', NETWORK_ERROR_MESSAGE, NETWORK_STATUS);
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    // The server's envelope already holds user-safe words (core's errors.ts); use them as sent.
    const envelope = errorResponseSchema.safeParse(body);
    return envelope.success
      ? failure(envelope.data.error.code, envelope.data.error.message, response.status)
      : failure('INTERNAL', UNREADABLE_RESPONSE_MESSAGE, response.status);
  }
  const parsed = schema.safeParse(body);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : failure('INTERNAL', UNREADABLE_RESPONSE_MESSAGE, response.status);
}

/**
 * GET a same-origin path and validate the reply.
 * @example
 * const health = await getJson(API_PATHS.health, healthResponseSchema);
 */
export function getJson<S extends z.ZodType>(
  path: string,
  schema: S,
  signal?: AbortSignal,
): Promise<ApiResult<z.output<S>>> {
  return request(path, schema, { headers: JSON_HEADERS, signal: signal ?? null });
}

/**
 * POST a JSON body to a same-origin path and validate the reply.
 * @example
 * const answer = await postJson('/api/example/summarise', summariseResponseSchema, { text });
 */
export function postJson<S extends z.ZodType>(
  path: string,
  schema: S,
  payload: unknown,
  signal?: AbortSignal,
): Promise<ApiResult<z.output<S>>> {
  return request(path, schema, {
    method: 'POST',
    headers: { ...JSON_HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: signal ?? null,
  });
}

/**
 * GET /api/health: the version and whether (and which) AI models are configured.
 * @example
 * const health = await fetchHealth(); // { ok: true, value: { status: 'ok', version: '0.1.0', ai } }
 */
export function fetchHealth(signal?: AbortSignal): Promise<ApiResult<HealthResponse>> {
  return getJson(API_PATHS.health, healthResponseSchema, signal);
}
