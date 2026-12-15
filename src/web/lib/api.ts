/**
 * The typed client for the server's API.
 *
 * Responsibility: call relative `/api` paths on the same origin, check every reply against
 * core's zod contract, end every request by a deadline, and turn every failure (no network, an
 * error status, an off-contract body, a reply that never finishes) into an ApiError whose message
 * a reader can act on. Boundary: the only module in the web app that calls `fetch`; feature
 * clients (the planner's api.ts) build on `getJson` and `postJson` and never parse a reply
 * themselves.
 */
import type { z } from 'zod';
import type { ErrorCode } from '../../core/errors.js';
import { type Result, err } from '../../core/result.js';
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

/** Where the server mounts every route; core's route tables hold the part after it. */
export const API_PREFIX = '/api';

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
export const TOO_SLOW_MESSAGE = 'The reply took too long to arrive. Please try again.';

/**
 * How long one request may take, reply included: past the server's longest request (three
 * models x 25 s + 15 s) and the 100 s a proxy waits for a reply, so no valid answer is cut. A
 * reply that stalls on the way then ends in words instead of a busy line that never stops.
 */
export const REQUEST_DEADLINE_MS = 100_000;

interface Deadline {
  readonly signal: AbortSignal;
  readonly expired: () => boolean;
  readonly stop: () => void;
}

/** A signal that aborts when the caller's does or when the deadline passes. */
function deadlineFor(caller: AbortSignal | null | undefined): Deadline {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, REQUEST_DEADLINE_MS);
  const forward = (): void => {
    controller.abort();
  };
  if (caller?.aborted === true) controller.abort();
  else caller?.addEventListener('abort', forward, { once: true });
  return {
    signal: controller.signal,
    expired: () => expired,
    stop: () => {
      clearTimeout(timer);
      caller?.removeEventListener('abort', forward);
    },
  };
}

const JSON_HEADERS = { Accept: 'application/json' } as const;

function failure(code: ErrorCode, message: string, status: number): ApiResult<never> {
  return err({ code, message, status });
}

const tooSlow = (): ApiResult<never> =>
  failure('UPSTREAM_TIMEOUT', TOO_SLOW_MESSAGE, NETWORK_STATUS);

/** Sends one request and reads the reply as `schema`, or as the server's error envelope. */
async function exchange<S extends z.ZodType>(
  path: string,
  schema: S,
  init: RequestInit,
  deadline: Deadline,
): Promise<ApiResult<z.output<S>>> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: 'same-origin', ...init, signal: deadline.signal });
  } catch {
    if (deadline.expired()) return tooSlow();
    // Offline, DNS, or a request aborted by a newer one (whose answer is dropped anyway).
    return failure('UNAVAILABLE', NETWORK_ERROR_MESSAGE, NETWORK_STATUS);
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (deadline.expired()) return tooSlow();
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

/** One request under the deadline; the timer stops as soon as the reply is read. */
async function request<S extends z.ZodType>(
  path: string,
  schema: S,
  init: RequestInit,
): Promise<ApiResult<z.output<S>>> {
  const deadline = deadlineFor(init.signal);
  try {
    return await exchange(path, schema, init, deadline);
  } finally {
    deadline.stop();
  }
}

/**
 * GET a same-origin path and validate the reply; `headers` adds request headers (a key).
 * @example
 * const health = await getJson(API_PATHS.health, healthResponseSchema);
 */
export function getJson<S extends z.ZodType>(
  path: string,
  schema: S,
  signal?: AbortSignal,
  headers: Readonly<Record<string, string>> = {},
): Promise<ApiResult<z.output<S>>> {
  return request(path, schema, {
    headers: { ...JSON_HEADERS, ...headers },
    signal: signal ?? null,
  });
}

/**
 * POST a JSON body to a same-origin path and validate the reply.
 * @example
 * const result = await postJson('/api/trio/mastermind', mastermindResponseSchema, { event });
 */
export function postJson<S extends z.ZodType>(
  path: string,
  schema: S,
  payload: unknown,
  signal?: AbortSignal,
): Promise<ApiResult<z.output<S>>> {
  return sendJson('POST', path, schema, payload, signal);
}

/**
 * Sends a JSON body with any method and validates the reply (saved plans are replaced with PUT and
 * deleted with DELETE).
 * @example
 * await sendJson('PUT', '/api/plans/TT-7K4M-92QX', planStampSchema, { baseRev: 3, shared });
 */
export function sendJson<S extends z.ZodType>(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  schema: S,
  payload: unknown,
  signal?: AbortSignal,
): Promise<ApiResult<z.output<S>>> {
  return request(path, schema, {
    method,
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
