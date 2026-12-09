/**
 * Last-resort error handler (registered last).
 *
 * Responsibility: map body-parser failures (oversize, malformed JSON, an unsupported charset or
 * encoding) to their envelope and anything unexpected to a generic 500.
 * Boundary: stack traces and error messages stay in the server log as a hint; the client only
 * ever sees the code and the user-safe copy.
 */
import type { ErrorRequestHandler } from 'express';
import { type AppError, appError } from '../../core/errors.js';
import { sendError } from '../http/respond.js';
import type { Logger } from '../logger.js';

const UNSUPPORTED_MEDIA_STATUS = 415;
const CLIENT_ERRORS = { min: 400, max: 499 } as const;
/** One log line's worth of diagnosis; a longer message is usually a dumped payload. */
const MAX_HINT_CHARS = 200;

/** A property of an unknown thrown value, narrowed with `in` instead of a cast. */
function field(error: unknown, name: 'status' | 'type'): unknown {
  if (typeof error !== 'object' || error === null) return undefined;
  if (name === 'status') return 'status' in error ? error.status : undefined;
  return 'type' in error ? error.type : undefined;
}

/** The 4xx status http-errors puts on body-parser failures, if any. */
function clientErrorStatus(error: unknown): number | undefined {
  const status = field(error, 'status');
  return typeof status === 'number' && status >= CLIENT_ERRORS.min && status <= CLIENT_ERRORS.max
    ? status
    : undefined;
}

/**
 * The AppError for a thrown value, by the `type` tag body-parser puts on its errors.
 * @example
 * toAppError({ type: 'entity.too.large', status: 413 }).code; // 'PAYLOAD_TOO_LARGE'
 */
export function toAppError(error: unknown): AppError {
  const type = field(error, 'type');
  if (type === 'entity.too.large') return appError('PAYLOAD_TOO_LARGE');
  if (type === 'entity.parse.failed') {
    return appError('VALIDATION_FAILED', 'The request body is not valid JSON.');
  }
  const status = clientErrorStatus(error);
  if (status === UNSUPPORTED_MEDIA_STATUS) return appError('UNSUPPORTED_MEDIA_TYPE');
  if (status !== undefined) {
    return appError('VALIDATION_FAILED', 'The request body could not be read.');
  }
  const hint = error instanceof Error ? `${error.name}: ${error.message}` : 'non-error thrown';
  return appError('INTERNAL', undefined, hint.slice(0, MAX_HINT_CHARS));
}

/**
 * Creates the Express error handler.
 * @example
 * app.use(createErrorHandler(logger));
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const appErr = toAppError(error);
    if (appErr.code === 'INTERNAL') {
      logger.log('ERROR', 'unhandled error', { hint: appErr.internalHint ?? 'unknown' });
    }
    sendError(res, appErr);
  };
}
