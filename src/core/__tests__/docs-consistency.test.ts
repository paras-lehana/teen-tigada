/**
 * Tests that the root documents tell the truth about the repository.
 *
 * Responsibility: the package, the README version line and the newest CHANGELOG entry name one
 * version; every relative link and every backticked repository path in README.md and PROMPTS.md
 * points at a file that exists; every prompt file under prompts/ (when that folder exists) is
 * listed in PROMPTS.md. Boundary: reads the working tree only (it lives with the core tests so the
 * node project runs it); the health route's version is checked by the server and e2e tests.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/** This file sits in src/core/__tests__, three levels below the repository root. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
/** The documents an evaluator reads first; both are checked for dead references. */
const LINKED_DOCS = ['README.md', 'PROMPTS.md'] as const;
/** Folders that are never published: a reference into one is dead on GitHub even if it exists here. */
const UNPUBLISHED_DIRS: ReadonlySet<string> = new Set([
  'node_modules',
  'dist',
  'coverage',
  'docs',
  'test-results',
  'playwright-report',
]);
/** A backticked token is checked only when it looks like a repository path. */
const PATH_LIKE =
  /^(?:(?:src|e2e|scripts|prompts|\.github)\/[\w./@-]+|[\w-]+\.(?:md|ts|tsx|sh|css|json|ya?ml|c?js|mjs))$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const MANIFEST = z.object({ version: z.string().regex(SEMVER) });

const read = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

/** Relative link targets and backticked repository paths in a markdown text. */
function referencesIn(text: string): string[] {
  const links = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1] ?? '');
  const ticks = [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1] ?? '');
  return [
    ...links.filter((target) => !/^(?:[a-z][a-z+.-]*:|#)/i.test(target)),
    ...ticks.filter((token) => PATH_LIKE.test(token)),
  ];
}

/** A reference with its anchor, line suffix, leading "./" and trailing slash removed. */
function normalise(reference: string): string {
  return (reference.split('#')[0] ?? '')
    .replace(/:\d+(?:-\d+)?$/, '')
    .replace(/^\.\//, '')
    .replace(/\/$/, '');
}

/** Whether a root-relative reference names a published file or folder. */
function resolves(reference: string): boolean {
  const clean = normalise(reference);
  // Templates and globs ("src/**/*.ts", "{name}") are patterns, not paths.
  if (clean === '' || /[*{}]|\.\.\./.test(clean)) return true;
  if (UNPUBLISHED_DIRS.has(clean.split('/')[0] ?? '')) return false;
  return existsSync(join(ROOT, clean));
}

/** Every markdown file under prompts/, as a root-relative path with forward slashes. */
function promptFiles(): string[] {
  if (!existsSync(join(ROOT, 'prompts'))) return [];
  return readdirSync(join(ROOT, 'prompts'), { recursive: true, encoding: 'utf8' })
    .map((path) => `prompts/${path.replaceAll('\\', '/')}`)
    .filter((path) => path.endsWith('.md'));
}

describe('the root documents', () => {
  it('include the README, the CHANGELOG and the prompts log', () => {
    expect(
      ['README.md', 'CHANGELOG.md', ...LINKED_DOCS].filter((doc) => !existsSync(join(ROOT, doc))),
    ).toEqual([]);
  });

  it('name one version: package.json, the README version line and the newest CHANGELOG entry', () => {
    const { version } = MANIFEST.parse(JSON.parse(read('package.json')));
    expect(/^Version (\S+)/m.exec(read('README.md'))?.[1]).toBe(version);
    expect(/^## \[?(\d+\.\d+\.\d+)\]?/m.exec(read('CHANGELOG.md'))?.[1]).toBe(version);
  });

  it.each(LINKED_DOCS)('%s: every relative link and repository path exists', (doc) => {
    const dead = referencesIn(read(doc)).filter((reference) => !resolves(reference));
    expect(dead).toEqual([]);
  });

  it('PROMPTS.md lists every file in prompts/', () => {
    const listed = new Set(referencesIn(read('PROMPTS.md')).map(normalise));
    expect(promptFiles().filter((file) => !listed.has(file))).toEqual([]);
  });
});

describe('the reference checks themselves', () => {
  it.each([
    ['[a](src/server/app.ts)', ['src/server/app.ts']],
    ['[b](https://example.com) [c](#usage) [d](mailto:x@y.z)', []],
    ['`src/core/result.ts` and `npm run verify`', ['src/core/result.ts']],
  ] as const)('finds the references in %s', (text, expected) => {
    expect(referencesIn(text)).toEqual(expected);
  });

  it.each([
    ['./package.json#L2', true],
    ['src/**/*.ts', true],
    ['docs/plan.md', false],
    ['src/no-such-file.ts', false],
  ] as const)('resolves %s as %s', (reference, expected) => {
    expect(resolves(reference)).toBe(expected);
  });
});
