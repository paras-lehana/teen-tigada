/**
 * Static web serving: the built single-page app on the same origin as the API.
 *
 * Responsibility: cache fingerprinted assets for a year, revalidate the HTML every time so a
 * deploy takes effect at once, and answer every page path with HTML: a page the build rendered
 * ahead of time ("/" and "/about", with their real heading and text for crawlers and the first
 * paint) gets its own file, any other app page (core's PAGE_PATHS) the empty shell with status
 * 200, and any other path the shell with status 404, which the app renders as its not-found
 * page, so search engines and link checkers see a real 404.
 * Boundary: never answers an /api path or a missing file with an extension (those get the JSON
 * 404 from app.ts); without a web build no fallback is registered at all. The browser replaces a
 * rendered page with the live app once its script runs (main.tsx).
 */
import { existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import express, { type Express } from 'express';
import { PAGE_PATHS } from '../core/product.js';
import { type PageHtml, loadPageHtml, sendPageHtml } from './http/page-html.js';

/** One year: Vite fingerprints /assets/* names, so their content never changes. */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';
/**
 * Revalidate every time so a new deploy's shell (and its asset names) is picked up; no-transform
 * so no proxy rewrites the page (an injected analytics script would break the strict CSP).
 */
export const SHELL_CACHE = 'no-cache, no-transform';
/** A path ending in a file extension asks for a file, never for a client route. */
const FILE_REQUEST = /\.[A-Za-z0-9]{1,8}$/;

const KNOWN_PAGES: ReadonlySet<string> = new Set(PAGE_PATHS);
/** One trailing slash, which the web router ignores ("/about/" is "/about"). */
const TRAILING_SLASH = /(?<=.)\/$/;

/**
 * Where the build writes its prerendered pages (vite.config.ts). A dot-folder, which
 * express.static never serves, so each page is reachable only at its own route.
 */
const PRERENDER_DIR = '.pages';

/** True when the SPA fallback may answer this request with the shell. */
function isPageRequest(method: string, path: string): boolean {
  const readOnly = method === 'GET' || method === 'HEAD';
  const api = path === '/api' || path.startsWith('/api/');
  return readOnly && !api && !FILE_REQUEST.test(path);
}

/** Each app page's prerendered HTML, for the pages the build rendered: "/" is index.html. */
function loadPrerendered(webDistDir: string): ReadonlyMap<string, PageHtml> {
  const pages = new Map<string, PageHtml>();
  for (const path of PAGE_PATHS) {
    const file = join(webDistDir, PRERENDER_DIR, `${path === '/' ? 'index' : path.slice(1)}.html`);
    if (existsSync(file)) pages.set(path, loadPageHtml(file));
  }
  return pages;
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
  const shell = loadPageHtml(indexPath);
  const prerendered = loadPrerendered(webDistDir);
  app.use((req, res, next) => {
    if (!isPageRequest(req.method, req.path)) {
      next();
      return;
    }
    // From memory with a preset ETag: a navigation costs no filesystem call, and Express answers
    // a matching If-None-Match with an empty 304.
    res.setHeader('Cache-Control', SHELL_CACHE);
    const path = req.path.replace(TRAILING_SLASH, '');
    if (!KNOWN_PAGES.has(path)) {
      sendPageHtml(req, res, shell, 404);
      return;
    }
    sendPageHtml(req, res, prerendered.get(path) ?? shell);
  });
}
