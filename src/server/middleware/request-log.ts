/**
 * Request logging: one structured line per request.
 *
 * Responsibility: log the request id, method, route pattern, status, latency and whether the
 * client came through Cloudflare, at a severity that follows the status.
 * Boundary: never logs bodies, query strings, raw paths or IP addresses; the clock is injected.
 */
import type { Request, RequestHandler } from 'express';
import type { Logger, LogSeverity } from '../logger.js';
import { clientKeyOf } from './client-ip.js';
import { REQUEST_ID_HEADER } from './request-id.js';

const SERVER_ERROR = 500;
const CLIENT_ERROR = 400;

/** Pattern of the matched route, or a fixed label for static files and fallbacks. */
function routePattern(req: Request): string {
  const route: unknown = req.route;
  if (typeof route === 'object' && route !== null && 'path' in route) {
    return `${req.baseUrl}${String(route.path)}`;
  }
  return req.originalUrl.startsWith('/api') ? '/api/*' : 'static';
}

/** Severity by status class, so 5xx stand out in the log viewer. */
function severityOf(status: number): LogSeverity {
  if (status >= SERVER_ERROR) return 'ERROR';
  return status >= CLIENT_ERROR ? 'WARNING' : 'INFO';
}

/**
 * The request-log middleware (registered right after the request id).
 * @example
 * app.use(createRequestLog(logger, Date.now));
 */
export function createRequestLog(logger: Logger, now: () => number): RequestHandler {
  return (req, res, next) => {
    const startedAt = now();
    res.on('finish', () => {
      const status = res.statusCode;
      logger.log(severityOf(status), 'request', {
        requestId: String(res.getHeader(REQUEST_ID_HEADER) ?? ''),
        method: req.method,
        route: routePattern(req),
        status,
        latencyMs: now() - startedAt,
        clientSource: clientKeyOf(req).source,
      });
    });
    next();
  };
}
