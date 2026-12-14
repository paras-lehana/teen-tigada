/**
 * The theme picker in the header and its storage: six palettes on <html> as data-palette,
 * remembered; light, dark or the system's; Escape and an outside click close it; a blocked
 * store still applies the choice; start-up applies what was saved.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PALETTE_IDS,
  PALETTE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applySavedTheme,
  choosePalette,
  initialPalette,
  readStoredPalette,
} from '../lib/theme.js';
import { PALETTE_INFO } from '../theme/palettes.js';
import { ThemePicker } from '../theme/ThemePicker.js';
import { renderApp, stubFetch } from './helpers.js';

afterEach(() => {
  document.documentElement.removeAttribute('data-palette');
});

describe('theme picker', () => {
  it('opens from the header, applies and remembers a palette, and Escape closes it', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    const button = within(screen.getByRole('banner')).getByRole('button', { name: 'Theme' });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('dialog', { name: 'Theme' });
    expect(within(panel).getAllByRole('radio', { name: /./ })).toHaveLength(PALETTE_IDS.length + 3);
    const marigold = within(panel).getByRole('radio', { name: 'Marigold' });
    expect(marigold).toBeChecked();
    expect(marigold).toHaveFocus();
    expect(marigold).toHaveAccessibleDescription(PALETTE_INFO.marigold.description);

    await user.click(within(panel).getByRole('radio', { name: 'Peacock' }));
    expect(document.documentElement).toHaveAttribute('data-palette', 'peacock');
    expect(window.localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('peacock');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Theme' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('switches between light, dark and the system setting', async () => {
    const user = userEvent.setup();
    render(<ThemePicker />);
    await user.click(screen.getByRole('button', { name: 'Theme' }));
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('radio', { name: 'System' }));
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('closes on a click outside and leaves focus where the reader clicked', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ThemePicker />
        <button type="button">Elsewhere</button>
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Theme' }));
    expect(screen.getByRole('dialog', { name: 'Theme' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.queryByRole('dialog', { name: 'Theme' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('shows the stored palette as chosen on the next visit', async () => {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, 'midnight');
    const user = userEvent.setup();
    render(<ThemePicker />);
    expect(document.documentElement).toHaveAttribute('data-palette', 'midnight');
    await user.click(screen.getByRole('button', { name: 'Theme' }));
    expect(screen.getByRole('radio', { name: 'Midnight' })).toBeChecked();
  });
});

describe('palette storage', () => {
  it('reads only a known stored palette', () => {
    expect(readStoredPalette()).toBeNull();
    window.localStorage.setItem(PALETTE_STORAGE_KEY, 'sepia');
    expect(initialPalette()).toBe('marigold');
    window.localStorage.setItem(PALETTE_STORAGE_KEY, 'paper');
    expect(initialPalette()).toBe('paper');
  });

  it('applies the saved choices at start-up and follows the system with no stored theme', () => {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, 'rangoli');
    applySavedTheme();
    expect(document.documentElement).toHaveAttribute('data-palette', 'rangoli');
    expect(document.documentElement).not.toHaveAttribute('data-theme');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    applySavedTheme();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('still applies a palette when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    choosePalette('mehendi');
    expect(document.documentElement).toHaveAttribute('data-palette', 'mehendi');
  });
});
