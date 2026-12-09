#!/usr/bin/env node
/**
 * Kit rename: writes the product's name, slug and pitch where the starter kit has placeholders.
 *
 * Responsibility: replace {{PRODUCT_NAME}}, {{SLUG}} and {{PITCH}} in every text file the repository
 * tracks or would track (untracked files that .gitignore does not exclude; a plain folder walk when
 * git is not available), escape the value for JSON and HTML files, and print each file it changed
 * with the count. Boundary: touches only those three placeholders; never reads ignored files (.env,
 * docs/, node_modules, builds); skips itself and KIT.md, which name the placeholders on purpose.
 *
 * Usage: node scripts/rename.mjs --name "Product Name" --slug product-name --pitch "One line." [--dry-run]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Files that mention the placeholders as documentation, not as slots to fill. */
const SKIP = new Set(['scripts/rename.mjs', 'KIT.md', 'docs/KIT.md']);
/** Folders a plain walk never enters (the same ones .gitignore keeps out). */
const NEVER_WALK = new Set([
  '.git',
  'node_modules',
  'dist',
  'coverage',
  'docs',
  'tmp',
  'test-results',
  'playwright-report',
]);
/** Larger files are data or builds, never a kit file with a placeholder. */
const MAX_FILE_BYTES = 2_000_000;
/** npm package name rules plus a readable URL: lowercase, digits and inner hyphens, 3 to 50 chars. */
const SLUG_RULE = /^[a-z][a-z0-9-]{1,48}[a-z0-9]$/;
/** Characters that would break a code string, a JSON value or markup if written into a file as-is. */
const UNSAFE_TEXT = /["`\\<>{}$\r\n]/;
const PLACEHOLDER = /\{\{(PRODUCT_NAME|SLUG|PITCH)\}\}/g;
const ANY_PLACEHOLDER = /\{\{[A-Z_]+\}\}/;

const USAGE = `Usage: node scripts/rename.mjs --name "Product Name" --slug product-name --pitch "One line." [--dry-run]

  --name     the product name, as people read it (README title, page title)
  --slug     lowercase-with-hyphens: the package name, repository name and subdomain
  --pitch    the one-line pitch: who it helps and what it decides for them
  --dry-run  list what would change without writing
`;

/** Escapers by file extension; every other text file takes the value as typed. */
const ESCAPERS = {
  '.json': (value) => JSON.stringify(value).slice(1, -1),
  '.webmanifest': (value) => JSON.stringify(value).slice(1, -1),
  '.html': (value) => value.replaceAll('&', '&amp;'),
  '.svg': (value) => value.replaceAll('&', '&amp;'),
};

/**
 * The options from the command line, or an error message.
 * @returns {{ ok: true, values: { PRODUCT_NAME: string, SLUG: string, PITCH: string }, dryRun: boolean } | { ok: false, message: string }}
 */
function readOptions() {
  let parsed;
  try {
    parsed = parseArgs({
      options: {
        name: { type: 'string' },
        slug: { type: 'string' },
        pitch: { type: 'string' },
        'dry-run': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    }).values;
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  if (parsed.help) return { ok: false, message: '' };
  const name = (parsed.name ?? '').trim();
  const slug = (parsed.slug ?? '').trim();
  // A straight apostrophe would end a quoted code string; the typographic one reads the same.
  const pitch = (parsed.pitch ?? '').trim().replaceAll("'", '’');
  if (name === '' || slug === '' || pitch === '')
    return { ok: false, message: 'all of --name, --slug and --pitch are needed' };
  if (!SLUG_RULE.test(slug))
    return {
      ok: false,
      message: `slug "${slug}" must be lowercase letters, digits and inner hyphens (3 to 50)`,
    };
  const unsafe = [name, pitch].find((text) => UNSAFE_TEXT.test(text));
  if (unsafe !== undefined)
    return {
      ok: false,
      message: 'name and pitch take plain words: no quotes, backticks, backslashes, <>, {} or $',
    };
  const values = { PRODUCT_NAME: name.replaceAll("'", '’'), SLUG: slug, PITCH: pitch };
  return { ok: true, values, dryRun: parsed['dry-run'] };
}

/**
 * Every file below `dir` outside the never-walk folders and .env files, root-relative with "/".
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return NEVER_WALK.has(entry.name) ? [] : walk(full);
    const isSecretFile = entry.name.startsWith('.env') && entry.name !== '.env.example';
    return entry.isFile() && !isSecretFile ? [relative(ROOT, full).replaceAll('\\', '/')] : [];
  });
}

/**
 * The files to consider: what git tracks or would track; a plain walk when git cannot answer.
 * @returns {string[]}
 */
function listFiles() {
  try {
    const out = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    );
    return [...new Set(out.split('\0').filter((path) => path !== ''))];
  } catch {
    return walk(ROOT);
  }
}

/**
 * The file's text, or undefined when it is missing, large or binary (holds a NUL byte).
 * @param {string} path root-relative
 * @returns {string | undefined}
 */
function readText(path) {
  const full = join(ROOT, path);
  try {
    if (statSync(full).size > MAX_FILE_BYTES) return undefined;
    const bytes = readFileSync(full);
    return bytes.includes(0) ? undefined : bytes.toString('utf8');
  } catch {
    return undefined;
  }
}

/**
 * Replaces the placeholders in one file's text.
 * @param {string} path root-relative, for the escaper
 * @param {string} text
 * @param {Record<string, string>} values
 * @returns {{ text: string, count: number }}
 */
function fill(path, text, values) {
  const escape = ESCAPERS[extname(path).toLowerCase()] ?? ((value) => value);
  let count = 0;
  const next = text.replace(PLACEHOLDER, (_match, key) => {
    count += 1;
    return escape(values[key] ?? '');
  });
  return { text: next, count };
}

function main() {
  const options = readOptions();
  if (!options.ok) {
    if (options.message !== '') process.stderr.write(`rename: ${options.message}\n\n`);
    process.stderr.write(USAGE);
    process.exitCode = options.message === '' ? 0 : 1;
    return;
  }
  const { values, dryRun } = options;
  const changed = [];
  const leftover = [];
  for (const path of listFiles()
    .filter((file) => !SKIP.has(file))
    .sort()) {
    const text = readText(path);
    if (text === undefined || !text.includes('{{')) continue;
    const result = fill(path, text, values);
    if (result.count > 0) {
      changed.push(`  ${path}: ${result.count}`);
      if (!dryRun) writeFileSync(join(ROOT, path), result.text, 'utf8');
    }
    if (ANY_PLACEHOLDER.test(result.text)) leftover.push(`  ${path}`);
  }
  const verb = dryRun ? 'would change' : 'changed';
  process.stdout.write(
    `rename ${verb} ${changed.length} files (name "${values.PRODUCT_NAME}", slug "${values.SLUG}"):\n`,
  );
  process.stdout.write(
    changed.length > 0 ? `${changed.join('\n')}\n` : '  (no placeholders found)\n',
  );
  if (leftover.length > 0) {
    process.stdout.write(
      `other {{PLACEHOLDERS}} still present, fill them by hand:\n${leftover.join('\n')}\n`,
    );
  }
}

main();
