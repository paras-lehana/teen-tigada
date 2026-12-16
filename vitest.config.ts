/**
 * Vitest configuration: three projects (core, server, web) and one coverage gate.
 *
 * Responsibility: run src/core and src/server tests in plain Node (core is pure; the server is
 * exercised in-process with supertest, a fake model and a fake clock) and src/web tests in jsdom
 * with jest-dom matchers, then fail the coverage run below the house-rule floors per folder.
 * Boundary: test tooling only. The web has no coverage floor: Playwright journeys and axe
 * scans cover it instead.
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Windows: a working directory with a lowercase drive letter (c:\..., left by a shell that started
 * there) makes Vitest load itself twice, and every test file then fails with "Cannot read
 * properties of undefined (reading 'config')". Too late to fix here, so say what to do instead.
 */
if (/^[a-z]:/.test(process.cwd())) {
  throw new Error(
    'Vitest needs an uppercase drive letter here: cd "C:/<this folder>" and run it again.',
  );
}

/** House-rule floors for src/core: pure functions, so nearly every line is reachable from a table test. */
const CORE_FLOOR = { lines: 90, statements: 90, functions: 90, branches: 85 } as const;

/** House-rule floors for src/server: wiring and error paths count, network edges are faked. */
const SERVER_FLOOR = { lines: 75, statements: 75, functions: 75, branches: 65 } as const;

/**
 * A component journey in jsdom (type, click, await a re-render) takes about 1 s alone and passed
 * vitest's 5 s default on a busy machine, so the limit leaves four times that before a real hang
 * fails the run. The tour's journey waits for several lazy parts in a row (10 s each at most).
 */
const WEB_TEST_TIMEOUT_MS = 40_000;

/**
 * The stylesheets a web test reads as text (the tokens and the palettes, `?raw` in
 * tokens-contrast.test.tsx); Vitest blanks every other CSS import, which keeps component tests fast.
 */
const TOKEN_SHEET = /styles[\\/](tokens|palettes)\.css/;

export default defineConfig({
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: { name: 'core', environment: 'node', include: ['src/core/**/*.test.ts'] },
      },
      {
        extends: true,
        test: { name: 'server', environment: 'node', include: ['src/server/**/*.test.ts'] },
      },
      {
        extends: true,
        plugins: [react()],
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['src/web/**/*.test.{ts,tsx}'],
          setupFiles: ['./src/web/__tests__/setup.ts'],
          testTimeout: WEB_TEST_TIMEOUT_MS,
          css: { include: [TOKEN_SHEET] },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // index.ts and main.tsx only wire real I/O (listen, signals, the DOM root); the smoke test
      // and the browser journeys cover them.
      exclude: ['src/**/__tests__/**', 'src/server/index.ts', 'src/web/main.tsx', '**/*.d.ts'],
      reporter: ['text-summary', 'json-summary'],
      thresholds: {
        'src/core/**': CORE_FLOOR,
        'src/server/**': SERVER_FLOOR,
      },
    },
  },
});
