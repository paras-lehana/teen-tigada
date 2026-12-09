/**
 * The shell around every page: landmarks and the skip link, the current page in the nav, the
 * theme toggle, the 404 page with its way home, the lazily loaded About page with the live AI
 * set-up, and focus moving to the new page's heading after navigation.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PRODUCT } from '../../core/product.js';
import { HEALTH_FAILED_WORDS, NO_MODEL_WORDS } from '../components/AiSetupNote.js';
import { THEME_STORAGE_KEY } from '../lib/theme.js';
import { HEALTH_REPLY, jsonResponse, renderApp, stubFetch } from './helpers.js';

const THEME_BUTTON = 'Dark theme';

describe('layout', () => {
  it('has a skip link to main and the three landmarks', () => {
    stubFetch();
    renderApp('/');
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute(
      'href',
      '#main',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent(PRODUCT.pitch);
  });

  it('marks the current page in the main navigation', () => {
    stubFetch();
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'About' })).not.toHaveAttribute('aria-current');
  });
});

describe('theme toggle', () => {
  it('starts light without a system preference, then switches and remembers', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    const toggle = screen.getByRole('button', { name: THEME_BUTTON });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(toggle);
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('follows a dark system preference until the reader chooses', () => {
    stubFetch();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('dark') }));
    renderApp('/');
    expect(screen.getByRole('button', { name: THEME_BUTTON })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('404 page', () => {
  it('says the page is missing and leads home', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderApp('/no-such-page');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(document.title).toBe(`Page not found · ${PRODUCT.name}`);

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: /home page/ }));
    expect(screen.getByLabelText('Text to summarise')).toBeInTheDocument();
  });
});

describe('about page', () => {
  it('loads on visit and shows the live AI set-up and version', async () => {
    const fetchMock = stubFetch(jsonResponse(HEALTH_REPLY));
    renderApp('/about');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      `How ${PRODUCT.name} works`,
    );
    expect(
      await screen.findByText(/trying gemini-3\.5-flash-lite, then gemini-3\.1-flash-lite/),
    ).toBeInTheDocument();
    expect(screen.getByText('Version 0.1.0.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.anything());
    expect(document.title).toBe(`About · ${PRODUCT.name}`);
  });

  it('says plainly when no model is set up', async () => {
    stubFetch(jsonResponse({ ...HEALTH_REPLY, ai: { configured: false, models: [] } }));
    renderApp('/about');
    expect(await screen.findByText(NO_MODEL_WORDS)).toBeInTheDocument();
  });

  it('says so when the set-up cannot be checked', async () => {
    stubFetch(jsonResponse({ status: 'broken' }));
    renderApp('/about');
    expect(await screen.findByText(HEALTH_FAILED_WORDS)).toBeInTheDocument();
  });
});

describe('route focus', () => {
  it('moves focus to the new page heading after navigation', async () => {
    stubFetch(jsonResponse(HEALTH_REPLY));
    const user = userEvent.setup();
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('link', { name: 'About' }));

    const heading = await screen.findByRole('heading', { level: 1 });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
  });
});
