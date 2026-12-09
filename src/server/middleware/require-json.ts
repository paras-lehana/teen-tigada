/**
 * JSON body guard.
 *
 * Responsibility: refuse a request body that is not JSON with 415 UNSUPPORTED_MEDIA_TYPE before
 * anything parses it, so form posts and text bodies never reach a handler.
 * Boundary: a request without a body passes (the schema then says what is missing); the size cap
 * is express.json's `limit`, set next to this guard in app.ts.
 */
import type { RequestHandler } from 'express';
import { appError } from '../../core/errors.js';
import { sendError } from '../http/respond.js';

/**
 * Answers 415 to a body whose Content-Type is not JSON.
 * @example
 * api.use(requireJson, express.json({ limit: BODY_LIMIT }));
 */
export const requireJson: RequestHandler = (req, res, next) => {
  // `is` returns null when there is no body and false when the body has another type.
  if (req.is('application/json') === false) {
    sendError(res, appError('UNSUPPORTED_MEDIA_TYPE'));
    return;
  }
  next();
};
