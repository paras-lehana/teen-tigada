/**
 * AppError: the closed error taxonomy shared by core, server and web.
 *
 * Responsibility: one list of error codes, each mapped to exactly one HTTP status and one
 * user-safe message. Boundary: `internalHint` is for server logs only and is never serialised to
 * a client ({@link toPublicError} drops it).
 */

/**
 * Every failure the product can report. Adding a code makes both tables below a compile error
 * until it is mapped. FORBIDDEN, UNSUPPORTED_MEDIA_TYPE and PAYLOAD_TOO_LARGE serve the server's
 * same-origin guard, JSON guard and body-size limit.
 */
export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'FORBIDDEN',
  'UNSUPPORTED_MEDIA_TYPE',
  'PAYLOAD_TOO_LARGE',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'UPSTREAM_FAILURE',
  'UPSTREAM_TIMEOUT',
  'UNAVAILABLE',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** A typed, serialisable failure. */
export interface AppError {
  readonly code: ErrorCode;
  /** Short, user-safe explanation. Never contains user input or upstream text. */
  readonly message: string;
  /** Server-side diagnostic detail. Logged, never returned to a client. */
  readonly internalHint?: string;
}

/** The only shape an error takes on the wire (inside the `{ error }` envelope). */
export interface PublicError {
  readonly code: ErrorCode;
  readonly message: string;
}

/** HTTP status per code: a `Record`, so a missing code is a compile error. */
export const HTTP_STATUS_BY_CODE: Readonly<Record<ErrorCode, number>> = {
  VALIDATION_FAILED: 400,
  FORBIDDEN: 403,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PAYLOAD_TOO_LARGE: 413,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  UPSTREAM_FAILURE: 502,
  UPSTREAM_TIMEOUT: 504,
  UNAVAILABLE: 503,
  INTERNAL: 500,
};

/**
 * Default user-facing copy per code, written for a person reading on a phone. An AI failure
 * never blocks the user: every AI feature has an offline twin, so the copy says what is shown.
 */
export const DEFAULT_MESSAGE_BY_CODE: Readonly<Record<ErrorCode, string>> = {
  VALIDATION_FAILED: 'Some details look incomplete. Please check the highlighted fields.',
  FORBIDDEN: 'This request was refused. Please use the app from its own page.',
  UNSUPPORTED_MEDIA_TYPE: 'Please send the request in JSON format.',
  PAYLOAD_TOO_LARGE: 'That request is too long. Please shorten the text and try again.',
  NOT_FOUND: 'We could not find what you were looking for.',
  CONFLICT: 'This was changed somewhere else a moment ago. Please take the newest version first.',
  RATE_LIMITED: 'You are going a little fast. Please wait a moment and try again.',
  UPSTREAM_FAILURE: 'The AI helper is busy right now, so the offline result is shown instead.',
  UPSTREAM_TIMEOUT: 'The AI helper took too long, so the offline result is shown instead.',
  UNAVAILABLE: 'This feature is switched off right now. Everything else works as usual.',
  INTERNAL: 'Something went wrong on our side. Please try again.',
};

/**
 * Builds an {@link AppError}; the message defaults to the user-safe copy for the code.
 * @example
 * appError('RATE_LIMITED'); // { code: 'RATE_LIMITED', message: 'You are going a little fast…' }
 * appError('INTERNAL', undefined, 'cache down'); // internalHint kept for the log line only
 */
export function appError(code: ErrorCode, message?: string, internalHint?: string): AppError {
  const base = { code, message: message ?? DEFAULT_MESSAGE_BY_CODE[code] };
  return internalHint === undefined ? base : { ...base, internalHint };
}

/**
 * Strips server-only fields so an error can be sent to a client.
 * @example
 * toPublicError(appError('INTERNAL', undefined, 'cache down')); // { code: 'INTERNAL', message: '…' }
 */
export function toPublicError(error: AppError): PublicError {
  return { code: error.code, message: error.message };
}

/**
 * The HTTP status for an error code.
 * @example
 * httpStatusFor('NOT_FOUND'); // 404
 */
export function httpStatusFor(code: ErrorCode): number {
  return HTTP_STATUS_BY_CODE[code];
}
