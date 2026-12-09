/**
 * Socket limits for the Node HTTP server.
 *
 * Responsibility: cut off slow headers, header floods and endless requests, with the request
 * limit derived from the model timeout so a slow but valid AI answer is never cut.
 * Boundary: numbers and one setter; index.ts applies them to the listening server.
 */
import type { Server } from 'node:http';

/** A client gets ten seconds to send its request headers (slowloris guard). */
const HEADERS_TIMEOUT_MS = 10_000;
/** Longer than common proxy idle timeouts (60 s), so the proxy closes idle sockets first. */
const KEEP_ALIVE_TIMEOUT_MS = 65_000;
/** Browsers send about 20 headers; 64 leaves room for proxies without allowing a flood. */
const MAX_HEADERS = 64;
/** Room for parsing, guards and the response after the model attempts. */
const REQUEST_MARGIN_MS = 15_000;

export interface ServerLimits {
  readonly headersTimeout: number;
  readonly requestTimeout: number;
  readonly keepAliveTimeout: number;
  readonly maxHeadersCount: number;
}

/**
 * The limits for a server whose slowest request tries every model once.
 * @example
 * serverLimits({ modelTimeoutMs: 25_000, models: 2 }).requestTimeout; // 65000
 */
export function serverLimits(input: {
  readonly modelTimeoutMs: number;
  readonly models: number;
}): ServerLimits {
  return {
    headersTimeout: HEADERS_TIMEOUT_MS,
    requestTimeout: input.modelTimeoutMs * Math.max(1, input.models) + REQUEST_MARGIN_MS,
    keepAliveTimeout: KEEP_ALIVE_TIMEOUT_MS,
    maxHeadersCount: MAX_HEADERS,
  };
}

/**
 * Applies the limits to a listening server.
 * @example
 * applyServerLimits(app.listen(8080), serverLimits({ modelTimeoutMs: 25_000, models: 2 }));
 */
export function applyServerLimits(server: Server, limits: ServerLimits): Server {
  server.headersTimeout = limits.headersTimeout;
  server.requestTimeout = limits.requestTimeout;
  server.keepAliveTimeout = limits.keepAliveTimeout;
  server.maxHeadersCount = limits.maxHeadersCount;
  return server;
}
