/**
 * Request correlation id.
 *
 * Responsibility: keep a caller's `X-Request-Id` when it is a short safe token (so a report can be
 * matched to a log line), else mint one, and echo it on the response.
 * Boundary: an unsafe inbound id is replaced, never echoed; the id generator is injected.
 */
import type { RequestHandler } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';
/** Letters, digits and hyphens, 1–64 long: a UUID fits; CR/LF, quotes and spaces never do. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * The request-id middleware (registered first).
 * @example
 * app.use(createRequestId(randomUUID));
 */
export function createRequestId(newId: () => string): RequestHandler {
  return (req, res, next) => {
    const inbound = req.get(REQUEST_ID_HEADER);
    const requestId = inbound !== undefined && SAFE_REQUEST_ID.test(inbound) ? inbound : newId();
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  };
}
