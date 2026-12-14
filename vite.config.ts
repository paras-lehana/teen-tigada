/**
 * Vite build configuration for the web app in src/web.
 *
 * Responsibility: bundle the React app into dist/web, which the server serves on the same origin
 * as the API, and render the indexed pages ("/" and "/about") to HTML at build time, so a crawler
 * that runs no script, a link preview and the first paint all get the real heading and text.
 * Boundary: the dev proxy exists only so `npm run dev` reaches the local server; production never
 * proxies, because web and API share one origin (one container) and the web calls the relative
 * path /api. The prerender lives here, not in a script, because the image's build stage copies
 * only this file and src/ (Dockerfile).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import react from '@vitejs/plugin-react';
import { type ComponentType, type Context, StrictMode, createElement } from 'react';
import { prerenderToNodeStream } from 'react-dom/static';
import { MemoryRouter } from 'react-router-dom';
import { type Plugin, type Rolldown, createServer, defineConfig } from 'vite';
import type { PageMeta } from './src/web/lib/use-page-title.js';

/** The server's local origin (its PORT default), used by the dev proxy only. */
const LOCAL_API_ORIGIN = 'http://localhost:8080';

/**
 * The framework packages every page needs (react, react-dom, react-router, scheduler), with
 * either path separator so the split is the same on Windows and Linux builds.
 */
const REACT_VENDOR_MODULES =
  /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/;

/** zod, which the web uses to check every API response; it too changes only on an upgrade. */
const SCHEMA_VENDOR_MODULES = /[\\/]node_modules[\\/]zod[\\/]/;

/** The Latin part of the display face, the one every page's headings need first. */
const DISPLAY_FONT_FILE = /eczar-latin-wght-normal-[\w-]+\.woff2$/;

/**
 * The pages rendered at build time (as in sitemap.xml), each with the chunks of the lazily loaded
 * module it shows preloaded. The browser hydrates them (main.tsx): React adopts the markup, so
 * nothing is drawn twice and nothing moves.
 */
const PRERENDERED_PAGES: readonly { path: string; lazyModule?: string }[] = [
  { path: '/' },
  { path: '/about', lazyModule: 'pages/AboutPage.tsx' },
];

/** A dot-folder, never served as files: "/" is index.html, "/about" about.html (static-web.ts). */
const PRERENDER_DIR = '.pages';

/** The head tags a page fills in (by name, property or rel), each with the PageMeta field it takes. */
const HEAD_FIELDS: Readonly<Record<string, keyof PageMeta>> = {
  canonical: 'url',
  description: 'description',
  'og:description': 'description',
  'twitter:description': 'description',
  'og:title': 'title',
  'twitter:title': 'title',
  'og:url': 'url',
};
const HEAD_TAG =
  /(<(?:meta\s+(?:name|property)|link\s+rel)="([\w:]+)"\s+(?:content|href)=")[^"]*"/g;
const HTML_ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '"': '&quot;', '<': '&lt;' };

/**
 * Preload the headings' Latin font file, whose hashed name exists only after bundling.
 * Efficiency: right after the charset, so it is fetched before the stylesheet and the scripts
 * instead of queued behind them, and a prerendered page's headings get their face before the
 * first paint rather than swapping to it (and moving) after.
 */
function preloadDisplayFont(): Plugin {
  return {
    name: 'preload-display-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, context) {
        const file = Object.keys(context.bundle ?? {}).find((name) => DISPLAY_FONT_FILE.test(name));
        if (file === undefined) return html;
        const link = `<link rel="preload" href="/${file}" as="font" type="font/woff2" crossorigin>`;
        return html.replace(/<meta charset="UTF-8" \/>/, (charset) => `${charset}\n    ${link}`);
      },
    },
  };
}

type Collector = ((meta: PageMeta) => void) | null;
type Loader = (url: string) => Promise<Record<string, unknown>>;

interface AppModules {
  readonly App: ComponentType;
  readonly PageMetaContext: Context<Collector>;
}

function isComponent(value: unknown): value is ComponentType {
  return typeof value === 'function';
}

function isContext(value: unknown): value is Context<Collector> {
  return typeof value === 'object' && value !== null && 'Provider' in value;
}

/**
 * The app and its page-head collector, through Vite's SSR runner. It leaves packages to Node
 * (conditions node, module-sync), so the MemoryRouter above is the copy the app's hooks read.
 */
async function loadApp(load: Loader): Promise<AppModules> {
  const { App } = await load('/App.tsx');
  const { PageMetaContext } = await load('/lib/use-page-title.ts');
  if (!isComponent(App) || !isContext(PageMetaContext)) {
    throw new Error('the app or its PageMetaContext did not load');
  }
  return { App, PageMetaContext };
}

/** One page as HTML with every lazy part resolved, and the head values the page set. */
async function renderPage(
  app: AppModules,
  path: string,
): Promise<{ html: string; meta: PageMeta }> {
  const heads: PageMeta[] = [];
  const errors: unknown[] = [];
  const routed = createElement(MemoryRouter, { initialEntries: [path] }, createElement(app.App));
  const value = (meta: PageMeta): number => heads.push(meta);
  const provided = createElement(app.PageMetaContext, { value }, routed);
  const tree = createElement(StrictMode, null, provided);
  // No part is too big to stay in place: React would otherwise move a large part to the end of
  // the page behind an inline script, which the strict CSP blocks.
  const { prelude } = await prerenderToNodeStream(tree, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError: (error) => {
      errors.push(error);
    },
  });
  const html = await text(prelude);
  const meta = heads.at(-1);
  if (/<(script|template)\b/.test(html)) errors.push('an outlined part');
  if (errors.length > 0 || meta === undefined) {
    throw new Error(`${path} did not render: ${errors.map(String).join('; ') || 'no page title'}`);
  }
  return { html, meta };
}

/** A lazily loaded module's chunk and every chunk it imports, to load in parallel with the app. */
function chunkTree(bundle: Rolldown.OutputBundle, module: string): string[] {
  const chunks = Object.values(bundle).filter((item) => item.type === 'chunk');
  const own = chunks.find((chunk) => chunk.facadeModuleId?.replaceAll('\\', '/').endsWith(module));
  const files = new Set(own === undefined ? [] : [own.fileName]);
  // A Set visits what is added while it is iterated, so this walks the whole import tree.
  for (const file of files) {
    for (const dep of chunks.find((chunk) => chunk.fileName === file)?.imports ?? [])
      files.add(dep);
  }
  return [...files];
}

/** The shell with the page's head values, its module's chunks preloaded and its HTML in #root. */
function fillShell(
  shell: string,
  page: { html: string; meta: PageMeta },
  preload: readonly string[],
): string {
  const escape = (value: string): string => value.replace(/[&"<]/g, (c) => HTML_ESCAPES[c] ?? c);
  const field = (name: string): string => escape(page.meta[HEAD_FIELDS[name] ?? 'title'] ?? '');
  const hints = preload
    .filter((file) => !shell.includes(file))
    .map((file) => `  <link rel="modulepreload" crossorigin href="/${file}">\n  `);
  return shell
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(page.meta.title)}</title>`)
    .replace(HEAD_TAG, (tag, start: string, name: string) =>
      name in HEAD_FIELDS ? `${start}${field(name)}"` : tag,
    )
    .replace('</head>', () => `${hints.join('')}</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${page.html}</div>`);
}

/**
 * Renders PRERENDERED_PAGES into dist/web/.pages once the bundle is written. If a page cannot
 * render (a browser-only API used while rendering, say), a warning skips the step and the server
 * sends the plain shell as before, so the live site keeps working.
 */
function prerenderPages(): Plugin {
  let root = '';
  let outDir = '';
  return {
    name: 'prerender-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    async writeBundle(_options, bundle) {
      const server = await createServer({
        configFile: false,
        root,
        mode: 'production',
        logLevel: 'error',
        appType: 'custom',
        plugins: [react()],
        optimizeDeps: { noDiscovery: true, include: [] },
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      });
      try {
        const app = await loadApp((url) => server.ssrLoadModule(url));
        const shell = await readFile(join(outDir, 'index.html'), 'utf8');
        await mkdir(join(outDir, PRERENDER_DIR), { recursive: true });
        for (const { path, lazyModule } of PRERENDERED_PAGES) {
          const preload = lazyModule === undefined ? [] : chunkTree(bundle, `/${lazyModule}`);
          const html = fillShell(shell, await renderPage(app, path), preload);
          const file = `${path === '/' ? 'index' : path.slice(1)}.html`;
          await writeFile(join(outDir, PRERENDER_DIR, file), html);
        }
      } catch (error) {
        this.warn(`prerender skipped, the server sends the plain shell: ${String(error)}`);
      } finally {
        await server.close();
      }
    },
  };
}

export default defineConfig({
  root: 'src/web',
  plugins: [react(), preloadDisplayFont(), prerenderPages()],
  build: {
    // Relative to `root`: the server serves dist/web from the repository root.
    outDir: '../../dist/web',
    emptyOutDir: true,
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Efficiency: React, the router and zod change only on a dependency upgrade, so they get
          // long-cached chunks of their own; a release re-downloads only the app's code.
          groups: [
            { name: 'react-vendor', test: REACT_VENDOR_MODULES },
            { name: 'schema-vendor', test: SCHEMA_VENDOR_MODULES },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': LOCAL_API_ORIGIN,
    },
  },
});
