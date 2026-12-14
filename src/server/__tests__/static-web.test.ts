/**
 * The prerendered pages on the real `buildApp`: which HTML answers which path, the encodings the
 * server compresses pages in itself (they go out no-transform), and that the build's page folder
 * is never served as files.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { SHELL_CACHE } from '../static-web.js';
import { makeApp, webBuild } from './helpers.js';

/** A web build with the two pages vite.config.ts renders ahead of time. */
function prerenderedBuild(): { dir: string; shell: string; home: string; about: string } {
  const { dir, html: shell } = webBuild();
  const home = `<!doctype html><title>Home</title><div id="root"><h1>Plan</h1>${'x'.repeat(2000)}</div>`;
  const about = '<!doctype html><title>About</title><div id="root" data-hydrate><h1>How</h1></div>';
  mkdirSync(join(dir, '.pages'));
  writeFileSync(join(dir, '.pages', 'index.html'), home);
  writeFileSync(join(dir, '.pages', 'about.html'), about);
  return { dir, shell, home, about };
}

describe('prerendered pages', () => {
  const build = prerenderedBuild();
  const { app } = makeApp({ webDistDir: build.dir });

  it.each([
    ['/', 200, build.home],
    ['/about', 200, build.about],
    ['/about/', 200, build.about],
    ['/passport', 200, build.shell],
    ['/no-such-page', 404, build.shell],
  ])('answers %s with status %i and its own HTML', async (path, status, html) => {
    const res = await request(app).get(path).set('Accept-Encoding', 'identity');
    expect(res.status).toBe(status);
    expect(res.text).toBe(html);
    expect(res.headers['cache-control']).toBe(SHELL_CACHE);
  });

  it('never serves the page folder as files', async () => {
    const res = await request(app).get('/.pages/index.html');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('sends Brotli or gzip by what the client accepts, and plain bytes otherwise', async () => {
    const cases = [
      ['gzip, deflate, br', 'br'],
      ['br;q=0, gzip', 'gzip'],
      ['identity', undefined],
    ] as const;
    for (const [accept, encoding] of cases) {
      const res = await request(app).get('/').set('Accept-Encoding', accept);
      expect(res.headers['content-encoding']).toBe(encoding);
      expect(String(res.headers.vary)).toContain('Accept-Encoding');
      // supertest decodes the body, so this proves the encoded bytes are the same page.
      expect(res.text).toBe(build.home);
    }
  });

  it('answers a matching If-None-Match on a prerendered page with an empty 304', async () => {
    const first = await request(app).get('/about');
    const again = await request(app).get('/about').set('If-None-Match', String(first.headers.etag));
    expect(again.status).toBe(304);
    expect(again.text).toBe('');
  });
});
