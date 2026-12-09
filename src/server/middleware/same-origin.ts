/**
 * Same-origin guard for the model-backed routes.
 *
 * Responsibility: refuse a browser request that another site started (fetch metadata, or an
 * Origin that is not this host), so a third-party page cannot spend the app's free-tier model
 * quota through a visitor's browser.
 * Boundary: a client that sends neither header (curl, a smoke test, supertest) is not a cross-site
 * browser request and passes; the rate limits still apply to it.
 */
import type { Request, RequestHandler } from 'express';
import { appError } from '../../core/errors.js';
import { sendError } from '../http/respond.js';

/** Sec-Fetch-Site values a browser sends for this site's own pages, or for a typed URL. */
const OWN_SITE_FETCHES: ReadonlySet<string> = new Set(['same-origin', 'none']);

export interface OriginHeaders {
  readonly fetchSite: string | undefined;
  readonly origin: string | undefined;
  readonly host: string | undefined;
}

/**
 * True when a browser marks the request as started by another site.
 * @example
 * isCrossSite({ fetchSite: 'cross-site', origin: undefined, host: 'app.example.com' }); // true
 * isCrossSite({ fetchSite: undefined, origin: 'https://app.example.com', host: 'app.example.com' }); // false
 */
export function isCrossSite(request: OriginHeaders): boolean {
  if (request.fetchSite !== undefined) return !OWN_SITE_FETCHES.has(request.fetchSite);
  if (request.origin === undefined) return false;
  return !URL.canParse(request.origin) || new URL(request.origin).host !== request.host;
}

const headersOf = (req: Request): OriginHeaders => ({
  fetchSite: req.get('sec-fetch-site'),
  origin: req.get('origin'),
  host: req.get('host'),
});

/**
 * Answers 403 FORBIDDEN to a request another site started.
 * @example
 * const aiGuards = [limiter(AI_REQUESTS_PER_MINUTE), requireSameOrigin]; // app.ts
 * router.post('/example/summarise', ...aiGuards, handler);
 */
export const requireSameOrigin: RequestHandler = (req, res, next) => {
  if (isCrossSite(headersOf(req))) {
    sendError(res, appError('FORBIDDEN', undefined, 'cross-site request'));
    return;
  }
  next();
};
