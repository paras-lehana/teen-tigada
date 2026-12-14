/**
 * One built HTML page held in memory, ready to send in the smallest encoding the client accepts.
 *
 * Responsibility: read a page once at startup and compress it once with Brotli and gzip. Pages go
 * out `no-transform`, so neither the compression middleware nor a proxy compresses them on the
 * way; a prerendered page is tens of kilobytes, so the server sends it compressed itself.
 * Boundary: which page answers which path, and the caching headers, are static-web.ts's.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { Request, Response } from 'express';

/** A page's bytes in each encoding, and one weak validator for all of them. */
export interface PageHtml {
  readonly identity: Buffer;
  readonly br: Buffer;
  readonly gzip: Buffer;
  /** Weak, because the bytes on the wire differ by encoding while the page stays the same. */
  readonly etag: string;
}

type Encoding = 'br' | 'gzip' | 'identity';

/** An Accept-Encoding entry the client turned down: `br;q=0`. */
const REFUSED = /;\s*q=0(\.0*)?\s*$/;

/**
 * Reads and compresses the page at `file` (once, at startup: every deploy restarts the server).
 * @example
 * const shell = loadPageHtml(join(webDistDir, 'index.html'));
 */
export function loadPageHtml(file: string): PageHtml {
  const identity = readFileSync(file);
  return {
    identity,
    br: brotliCompressSync(identity, {
      params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY },
    }),
    gzip: gzipSync(identity, { level: constants.Z_BEST_COMPRESSION }),
    etag: `W/"${createHash('sha256').update(identity).digest('base64url')}"`,
  };
}

/** Brotli when the client takes it, else gzip, else the plain bytes. */
function chooseEncoding(header: string | undefined): Encoding {
  const accepted = new Set(
    (header ?? '')
      .split(',')
      .filter((entry) => !REFUSED.test(entry))
      .map((entry) => entry.split(';')[0]?.trim().toLowerCase()),
  );
  if (accepted.has('br')) return 'br';
  return accepted.has('gzip') ? 'gzip' : 'identity';
}

/**
 * Sends `page` with `status`; a 200 carries the page's ETag, so Express answers a matching
 * If-None-Match with an empty 304.
 * @example
 * sendPageHtml(req, res, shell, 404);
 */
export function sendPageHtml(req: Request, res: Response, page: PageHtml, status = 200): void {
  const encoding = chooseEncoding(req.get('Accept-Encoding'));
  res.vary('Accept-Encoding');
  if (encoding !== 'identity') res.setHeader('Content-Encoding', encoding);
  if (status === 200) res.setHeader('ETag', page.etag);
  res.status(status).type('html').send(page[encoding]);
}
