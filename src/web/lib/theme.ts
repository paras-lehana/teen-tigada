/**
 * The colour theme: the system's by default, or the reader's stored choice.
 *
 * Responsibility: read and remember the choice in localStorage and put it on <html> as
 * `data-theme`, which tokens.css keys off. Boundary: storage can be blocked (private mode, a
 * strict browser), so every access is inside try/catch; a blocked store only means the choice
 * is forgotten after this visit.
 */
import { PRODUCT } from '../../core/product.js';

export type Theme = 'light' | 'dark';

/** Namespaced by the product slug, so another app on the same origin never shares the key. */
export const THEME_STORAGE_KEY = `${PRODUCT.slug}:theme`;
const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * The stored choice, or null when there is none or storage is blocked.
 * @example
 * readStoredTheme(); // 'dark' after the reader chose dark
 */
export function readStoredTheme(): Theme | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

/**
 * The theme to show: the stored choice, else the system's (light where matchMedia is missing).
 * @example
 * initialTheme(); // 'dark' on a phone in dark mode with no stored choice
 */
export function initialTheme(): Theme {
  const stored = readStoredTheme();
  if (stored !== null) return stored;
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
    ? 'dark'
    : 'light';
}

/**
 * Puts a theme on <html> for this visit.
 * @example
 * applyTheme('dark');
 */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

/**
 * The reader's choice: applied now and remembered on this device when storage allows.
 * @example
 * chooseTheme('light');
 */
export function chooseTheme(theme: Theme): void {
  applyTheme(theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Blocked storage: the choice still applies for this visit.
  }
}
