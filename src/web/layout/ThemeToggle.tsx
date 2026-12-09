/**
 * The header's dark-theme switch.
 *
 * Responsibility: a pressed/not-pressed button (aria-pressed) named "Dark theme", with a sun or
 * moon icon; with no stored choice the system setting decides. Boundary: storage and the
 * `data-theme` attribute live in lib/theme.ts; main.tsx applies the theme before the first paint.
 */
import { type ReactElement, useState } from 'react';
import { chooseTheme, initialTheme } from '../lib/theme.js';

/** 24 x 24 icon paths: a sun (light theme on) and a crescent moon (dark theme on). */
const SUN_PATH =
  'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1';
const MOON_PATH = 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z';

export function ThemeToggle(): ReactElement {
  const [theme, setTheme] = useState(initialTheme);
  const dark = theme === 'dark';

  function toggle(): void {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    chooseTheme(next);
  }

  return (
    <button
      type="button"
      className="icon-button"
      aria-pressed={dark}
      title="Dark theme"
      onClick={toggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d={dark ? MOON_PATH : SUN_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="visually-hidden">Dark theme</span>
    </button>
  );
}
