/**
 * Response helpers: the single place an `AppError` becomes an HTTP response.
 *
 * Responsibility: send the `{ error: PublicError }` envelope with the status from core's one
 * table, and give handlers an AbortSignal that fires when the client leaves early.
 * Boundary: `internalHint` never leaves the process.
 */
import type { Response } from 'express';
import { type AppError, httpStatusFor, toPublicError } from '../../core/errors.js';

/**
 * Sends the error envelope with the status mapped from the code.
 * @example
 * sendError(res, appError('NOT_FOUND')); // 404 { error: { code: 'NOT_FOUND', message } }
 */
export function sendError(res: Response, error: AppError): void {
  res.status(httpStatusFor(error.code)).json({ error: toPublicError(error) });
}

/**
 * Aborts when the connection closes before the response ended. It listens on the RESPONSE: the
 * request's `close` fires once the body has been read, which would abort every call.
 * @example
 * await runner.run(job, input, abortOnClose(res));
 */
export function abortOnClose(res: Response): AbortSignal {
  const controller = new AbortController();
  // A client that left gets no further model attempts, which saves free-tier quota.
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller.signal;
}
