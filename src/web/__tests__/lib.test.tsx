/**
 * The web's small libraries: theme storage (including blocked storage), India's date, the badge
 * and AI set-up words, and the two hooks.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NO_MODEL_WORDS, setupWords } from '../lib/ai-setup.js';
import { indiaNow, indiaToday } from '../lib/india-time.js';
import { formatSeconds, provenanceWords } from '../lib/provenance.js';
import { THEME_STORAGE_KEY, chooseTheme, readStoredTheme, readThemeMode } from '../lib/theme.js';
import { useLatestRequest } from '../lib/use-latest-request.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { SITE_URL } from '../../core/product.js';
import { HEALTH_REPLY } from './helpers.js';

/** 18:42 UTC on 8 December is 00:12 on 9 December in India (UTC+05:30). */
const LATE_EVENING_UTC = new Date(Date.UTC(2026, 11, 8, 18, 42));

describe('theme', () => {
  it('reads only a valid stored choice', () => {
    expect(readStoredTheme()).toBeNull();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(readStoredTheme()).toBeNull();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(readStoredTheme()).toBe('dark');
    expect(readThemeMode()).toBe('dark');
  });

  it('still applies a choice when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(readStoredTheme()).toBeNull();
    chooseTheme('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});

describe('India time', () => {
  it("gives India's date and clock whatever the device zone", () => {
    expect(indiaNow(LATE_EVENING_UTC)).toEqual({ date: '2026-12-09', clock: '00:12' });
    expect(indiaToday(LATE_EVENING_UTC)).toBe('2026-12-09');
    expect(indiaToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('words', () => {
  it.each([
    [0, '0 s'],
    [1240, '1.2 s'],
    [12_000, '12 s'],
  ])('formats %i ms as %s', (ms, words) => {
    expect(formatSeconds(ms)).toBe(words);
  });

  it('names the model and time for Gemini and the reason offline', () => {
    expect(provenanceWords({ source: 'gemini', model: 'm', latencyMs: 900 }, 'Drafted')).toBe(
      'Drafted with Gemini · m · 0.9 s',
    );
    expect(provenanceWords({ source: 'offline', reason: 'not_set_up' }, 'Drafted')).toBe(
      'Offline helper · no AI key is set up on this server',
    );
  });

  it.each([
    ['quota', 'today’s free AI allowance is used up'],
    ['unavailable', 'the AI did not answer'],
    ['rejected', 'the AI’s answer broke a rule, so tested rules answered'],
  ] as const)('says why the offline helper answered (%s)', (reason, words) => {
    expect(provenanceWords({ source: 'offline', reason }, 'Built')).toBe(
      `Offline helper · ${words}`,
    );
  });

  it.each([
    [
      HEALTH_REPLY.ai,
      'Answers come from Gemini, trying gemini-3.5-flash-lite, then gemini-3.1-flash-lite. If none answers, the offline helper does.',
    ],
    [
      { configured: true, models: ['gemini-3.5-flash-lite'] },
      'Answers come from Gemini, trying gemini-3.5-flash-lite. If none answers, the offline helper does.',
    ],
    [{ configured: true, models: [] }, NO_MODEL_WORDS],
    [{ configured: false, models: ['gemini-3.5-flash-lite'] }, NO_MODEL_WORDS],
  ])('describes the AI set-up %j', (ai, words) => {
    expect(setupWords({ ...HEALTH_REPLY, ai })).toBe(words);
  });
});

describe('useLatestRequest', () => {
  it('drops a stale answer and aborts on unmount', async () => {
    const { result, unmount } = renderHook(() => useLatestRequest());
    const done = vi.fn();
    const signals: AbortSignal[] = [];
    let finishFirst: (value: string) => void = () => undefined;
    const slow = (signal: AbortSignal): Promise<string> => {
      signals.push(signal);
      return new Promise((resolve) => {
        finishFirst = resolve;
      });
    };

    act(() => {
      result.current(slow, done);
    });
    await act(async () => {
      result.current(() => Promise.resolve('second'), done);
      await Promise.resolve();
    });
    finishFirst('first');
    await act(async () => {
      await Promise.resolve();
    });
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith('second');
    expect(signals[0]?.aborted).toBe(true);

    act(() => {
      result.current(slow, done);
    });
    unmount();
    expect(signals[1]?.aborted).toBe(true);
  });
});

describe('usePageTitle', () => {
  it('names the page before the product', () => {
    renderHook(() => {
      usePageTitle('Settings');
    });
    expect(document.title).toMatch(/^Settings · /);
  });

  it('points the canonical link at the page on the main domain, and leaves it without a path', () => {
    const link = document.createElement('link');
    link.rel = 'canonical';
    link.href = `${SITE_URL}/`;
    document.head.append(link);
    renderHook(() => {
      usePageTitle('About', '/about');
    });
    expect(link.href).toBe(`${SITE_URL}/about`);
    renderHook(() => {
      usePageTitle('Page not found');
    });
    expect(link.href).toBe(`${SITE_URL}/about`);
    link.remove();
  });
});
