/**
 * The colour theme: light or dark (the system's by default) and one of six background palettes.
 *
 * Responsibility: read and remember both choices in localStorage and put them on <html> as
 * `data-theme` (tokens.css keys off it) and `data-palette` (palettes.css keys off it). With no
 * stored light/dark choice `data-theme` is left off, so the page follows the system live.
 * Boundary: storage can be blocked (private mode, a strict browser), so every access is inside
 * try/catch; a blocked store only means the choice is forgotten after this visit. The picker's
 * markup is theme/ThemePicker.tsx; main.tsx applies the saved choices before the first paint.
 */
import { STORAGE_PREFIX } from '../../core/product.js';

export type Theme = 'light' | 'dark';
/** The reader's light/dark choice; 'system' follows the device. */
export type ThemeMode = Theme | 'system';
export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

/** The background palettes, default first; palettes.css holds their colours. */
export const PALETTE_IDS = [
  'marigold',
  'peacock',
  'mehendi',
  'rangoli',
  'midnight',
  'paper',
] as const;
export type Palette = (typeof PALETTE_IDS)[number];
export const DEFAULT_PALETTE: Palette = 'marigold';

/** Namespaced by the product slug, so another app on the same origin never shares the key. */
export const THEME_STORAGE_KEY = `${STORAGE_PREFIX}:theme`;
export const PALETTE_STORAGE_KEY = `${STORAGE_PREFIX}:palette`;

function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Blocked storage: the choice still applies for this visit.
  }
}

/**
 * The stored choice, or null when there is none or storage is blocked.
 * @example
 * readStoredTheme(); // 'dark' after the reader chose dark
 */
export function readStoredTheme(): Theme | null {
  const stored = readKey(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : null;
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
  writeKey(THEME_STORAGE_KEY, theme);
}

/**
 * The light/dark choice as the picker shows it: the stored theme, else 'system'.
 * @example
 * readThemeMode(); // 'system' on a first visit
 */
export function readThemeMode(): ThemeMode {
  return readStoredTheme() ?? 'system';
}

/**
 * Applies and remembers a light/dark choice; 'system' forgets the stored one and takes
 * `data-theme` off <html>, so tokens.css follows the device from then on.
 * @example
 * chooseThemeMode('system');
 */
export function chooseThemeMode(mode: ThemeMode): void {
  if (mode !== 'system') {
    chooseTheme(mode);
    return;
  }
  delete document.documentElement.dataset.theme;
  writeKey(THEME_STORAGE_KEY, null);
}

function isPalette(value: string | null): value is Palette {
  return PALETTE_IDS.some((palette) => palette === value);
}

/**
 * The stored palette, or null when there is none, it is unknown or storage is blocked.
 * @example
 * readStoredPalette(); // 'peacock' after the reader chose it
 */
export function readStoredPalette(): Palette | null {
  const stored = readKey(PALETTE_STORAGE_KEY);
  return isPalette(stored) ? stored : null;
}

/**
 * The palette to show: the stored one, else marigold.
 * @example
 * initialPalette(); // 'marigold' on a first visit
 */
export function initialPalette(): Palette {
  return readStoredPalette() ?? DEFAULT_PALETTE;
}

/**
 * Puts a palette on <html> for this visit.
 * @example
 * applyPalette('midnight');
 */
export function applyPalette(palette: Palette): void {
  document.documentElement.dataset.palette = palette;
}

/**
 * The reader's palette: applied now and remembered on this device when storage allows.
 * @example
 * choosePalette('paper');
 */
export function choosePalette(palette: Palette): void {
  applyPalette(palette);
  writeKey(PALETTE_STORAGE_KEY, palette);
}

/**
 * Applies both saved choices at start-up: the stored light/dark (none = follow the system live)
 * and the stored palette. main.tsx calls it before the first render.
 * @example
 * applySavedTheme();
 */
export function applySavedTheme(): void {
  const stored = readStoredTheme();
  if (stored !== null) applyTheme(stored);
  applyPalette(initialPalette());
}
