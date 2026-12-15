/**
 * Web test setup: jest-dom matchers, and a clean page after every test.
 *
 * Responsibility: register the matchers on every test file's `expect`, silence jsdom's missing
 * layout APIs, and after each test reset the DOM, globals, storage, theme and title so no test
 * depends on another. Boundary: each test stubs the fetch replies it needs (helpers.tsx).
 */
import '@testing-library/jest-dom/vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi } from 'vitest';

// The side-effect import types the matchers and registers them once per worker; a worker that
// runs a second file reuses that cached module, so registering here covers every file.
expect.extend(matchers);

// jsdom has no layout: scrolling is a no-op it would otherwise report as "not implemented".
beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.title = '';
});
