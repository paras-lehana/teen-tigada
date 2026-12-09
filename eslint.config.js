/**
 * Repo-wide ESLint flat config: the lint gate.
 *
 * Responsibility: one rule set for src/core, src/server, src/web, the e2e suite, the scripts and
 * the tool configs, with zero warnings allowed (`npm run lint` passes --max-warnings 0), no inline
 * suppressions, the house-rule size gates as numbers and the import direction core -> nothing,
 * web -/-> server, server -/-> web.
 * Boundary: code rules only; layout belongs to Prettier, so eslint-config-prettier comes last and
 * switches the overlapping rules off.
 */
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Every TypeScript project the gate type-checks; typed rules read types from the first one that holds a file. */
const TS_PROJECTS = ['./tsconfig.test.json', './tsconfig.web.json', './tsconfig.e2e.json'];

/** Paths that leave a layer: matched on the import string, so `../server/app.js` and `../../web/x.js` both hit. */
const INTO_SERVER = '(^|/)server(/|$)';
const INTO_WEB = '(^|/)web(/|$)';
/** Node built-ins do I/O; core and the browser bundle never import them. */
const NODE_BUILTIN = '^node:';

/** Core is pure: nothing from the other layers, no I/O modules, no UI or HTTP framework. */
const CORE_IMPORTS = {
  patterns: [
    { regex: INTO_SERVER, message: 'src/core never imports src/server.' },
    { regex: INTO_WEB, message: 'src/core never imports src/web.' },
    { regex: NODE_BUILTIN, message: 'src/core is pure: pass data in instead of doing I/O.' },
  ],
  paths: ['express', 'helmet', 'compression', 'react', 'react-dom', 'react-router-dom'].map(
    (name) => ({ name, message: 'src/core is framework-free.' }),
  ),
};

/**
 * Core has no clock, no randomness and no network: today's date and nonces are passed in.
 * Each entry is an AST selector and the reason shown when it matches.
 */
const CORE_PURITY = [
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'src/core has no clock: take the time as a parameter.',
  },
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'src/core has no clock: take the time as a parameter.',
  },
  {
    selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
    message: 'src/core has no randomness: take a nonce or seed as a parameter.',
  },
  {
    selector: "CallExpression[callee.name='fetch']",
    message: 'src/core does no I/O: the server fetches and passes data in.',
  },
  {
    selector: "MemberExpression[object.name='process']",
    message: 'src/core never reads the process: config arrives as a parameter.',
  },
];

/** Strict CSP (`script-src 'self'; style-src 'self'`): no inline styles, scripts or raw HTML. */
const WEB_MARKUP = [
  {
    selector: "JSXAttribute[name.name='style']",
    message:
      "No inline styles (strict CSP). Use a class, or element.style.setProperty('--x', v) in an effect.",
  },
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'No raw HTML: render text and elements.',
  },
  {
    selector: 'JSXOpeningElement[name.name=/^(style|script)$/]',
    message: 'No inline <style> or <script> (strict CSP).',
  },
];

export default defineConfig(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'playwright-report/**',
      'test-results/**',
      'docs/**',
      'tmp/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { project: TS_PROJECTS, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      // House rule: no type casts. `as const` is always allowed by this rule; every other
      // assertion (`as T`, `<T>x`) becomes a schema parse, a type guard or a narrower type.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': false },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Counts and lengths read naturally in messages; objects and nullish values still may not.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // `onClick={() => setOpen(true)}` is the idiom; a void value used anywhere else is still an error.
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      // React accepts an async handler in a JSX attribute; a promise passed anywhere else must be handled.
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      'no-console': 'error',
      'no-warning-comments': ['error', { terms: ['todo', 'fixme', 'xxx'], location: 'anywhere' }],
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
      curly: ['error', 'multi-line'],
      // House lint gates: files under 250 lines (tests too), blocks nest at most three deep and
      // callbacks four, at most five parameters (more travel as one typed object), and a function
      // past 20 paths is split into named steps.
      'max-lines': ['error', { max: 250 }],
      'max-depth': ['error', 3],
      'max-nested-callbacks': ['error', 4],
      'max-params': ['error', 5],
      complexity: ['error', 20],
    },
  },
  {
    // House rule: explicit return types on everything a source module exports.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/__tests__/**'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'error',
    },
  },
  {
    files: ['src/core/**/*.ts'],
    ignores: ['src/core/**/__tests__/**'],
    rules: {
      'no-restricted-imports': ['error', CORE_IMPORTS],
      'no-restricted-syntax': ['error', ...CORE_PURITY],
    },
  },
  {
    files: ['src/server/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: INTO_WEB, message: 'src/server never imports src/web.' }] },
      ],
    },
  },
  {
    // config.ts is the only process.env reader; everything else receives config as a parameter.
    files: ['src/server/**/*.ts'],
    ignores: ['src/server/config.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message: 'Only src/server/config.ts reads process.env; take config as a parameter.',
        },
      ],
    },
  },
  {
    files: ['src/web/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
    },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.strict.rules,
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: INTO_SERVER, message: 'src/web never imports src/server: call /api.' },
            { regex: NODE_BUILTIN, message: 'The browser bundle has no Node built-ins.' },
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...WEB_MARKUP],
      // WebKit drops list semantics from `list-style: none` lists, so an explicit role="list" stays.
      'jsx-a11y/no-redundant-roles': ['error', { ul: ['list'], ol: ['list'] }],
      // The WAI-ARIA tabs pattern makes a tab panel focusable when its first content is not.
      'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['tabpanel'] }],
    },
  },
  {
    // Components stay under 150 lines: one component per file, split before it grows.
    files: ['src/web/**/*.tsx'],
    ignores: ['src/web/**/__tests__/**'],
    rules: {
      'max-lines': ['error', { max: 150 }],
    },
  },
  {
    // Tests assert on library values typed `any` (a supertest response body); explicit `any`
    // stays banned, and `expect(obj.method)` is how a spy is checked.
    files: ['src/**/__tests__/**/*.{ts,tsx}', 'e2e/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    // Plain JavaScript (this file, scripts/*.mjs) has no type information to check against.
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  prettier,
);
