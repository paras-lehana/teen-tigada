/**
 * Static web serving: the built single-page app on the same origin as the API.
 *
 * Responsibility: cache fingerprinted assets for a year, revalidate the HTML shell every time so
 * a deploy takes effect at once, and answer every client route with the shell.
 * Boundary: never answers an /api path or a missing file with an extension (those get the JSON
 * 404 from app.ts); without a web build no fallback is registered at all.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import express, { type Express } from 'express';

/** One year: Vite fingerprints /assets/* names, so their content never changes. */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
/**
 * Revalidate every time so a new deploy's shell (and its asset names) is picked up; no-transform
 * so no proxy rewrites the page (an injected analytics script would break the strict CSP).
 */
export const SHELL_CACHE = 'no-cache, no-transform';
/** A path ending in a file extension asks for a file, never for a client route. */
const FILE_REQUEST = /\.[A-Za-z0-9]{1,8}$/;

/** True when the SPA fallback may answer this request with the shell. */
function isPageRequest(method: string, path: string): boolean {
  const readOnly = method === 'GET' || method === 'HEAD';
  const api = path === '/api' || path.startsWith('/api/');
  return readOnly && !api && !FILE_REQUEST.test(path);
}

/**
 * Mounts static serving and the SPA fallback for `webDistDir`.
 * @example
 * registerStaticWeb(app, config.webDistDir);
 */
export function registerStaticWeb(app: Express, webDistDir: string): void {
  const assets = `${sep}assets${sep}`;
  app.use(
    express.static(webDistDir, {
      index: false,
      setHeaders: (res, path) =>
        res.setHeader('Cache-Control', path.includes(assets) ? IMMUTABLE_CACHE : SHELL_CACHE),
    }),
  );
  const indexPath = join(webDistDir, 'index.html');
  // Read once at startup: the image ships the web build and every deploy restarts the server.
  if (!existsSync(indexPath)) return;
  const html = readFileSync(indexPath);
  // Weak, because compression may change the bytes on the wire while the page stays the same.
  const etag = `W/"${createHash('sha256').update(html).digest('base64url')}"`;
  app.use((req, res, next) => {
    if (!isPageRequest(req.method, req.path)) {
      next();
      return;
    }
    // From memory with a preset ETag: a navigation costs no filesystem call, and Express answers
    // a matching If-None-Match with an empty 304.
    res.setHeader('Cache-Control', SHELL_CACHE);
    res.setHeader('ETag', etag);
    res.type('html').send(html);
  });
}
