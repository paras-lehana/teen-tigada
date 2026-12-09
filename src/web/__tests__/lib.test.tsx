/**
 * The web's small libraries: theme storage (including blocked storage), India's date, the badge
 * and privacy words, the example's input check, and the two hooks.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MAX_SUMMARISE_INPUT_CHARS } from '../../core/schemas/index.js';
import {
  EMPTY_INPUT_MESSAGE,
  LONG_INPUT_MESSAGE,
  summariseInputError,
} from '../example/use-summarise.js';
import { indiaNow, indiaToday } from '../lib/india-time.js';
import { NOTHING_HIDDEN, redactionSentence } from '../lib/privacy-words.js';
import { formatSeconds, provenanceWords } from '../lib/provenance.js';
import { THEME_STORAGE_KEY, chooseTheme, initialTheme, readStoredTheme } from '../lib/theme.js';
import { useLatestRequest } from '../lib/use-latest-request.js';
import { usePageTitle } from '../lib/use-page-title.js';

/** 18:42 UTC on 8 December is 00:12 on 9 December in India (UTC+05:30). */
const LATE_EVENING_UTC = new Date(Date.UTC(2026, 11, 8, 18, 42));

describe('theme', () => {
  it('reads only a valid stored choice', () => {
    expect(readStoredTheme()).toBeNull();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(readStoredTheme()).toBeNull();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(readStoredTheme()).toBe('dark');
    expect(initialTheme()).toBe('dark');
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
    expect(provenanceWords({ source: 'offline' }, 'Drafted', 'no key')).toBe(
      'Offline helper · no key',
    );
  });

  it.each([
    [[], NOTHING_HIDDEN],
    [[{ type: 'email' as const, count: 1 }], 'Hidden before the AI saw the text: 1 email address.'],
    [
      [
        { type: 'phone' as const, count: 2 },
        { type: 'aadhaar' as const, count: 1 },
      ],
      'Hidden before the AI saw the text: 2 phone numbers, 1 Aadhaar number.',
    ],
  ])('says what was hidden for %j', (redactions, words) => {
    expect(redactionSentence(redactions)).toBe(words);
  });

  it.each([
    ['', EMPTY_INPUT_MESSAGE],
    ['   \n ', EMPTY_INPUT_MESSAGE],
    ['x'.repeat(MAX_SUMMARISE_INPUT_CHARS + 1), LONG_INPUT_MESSAGE],
    ['Rent is due on the 5th.', undefined],
  ])('checks the example input %#', (text, problem) => {
    expect(summariseInputError(text)).toBe(problem);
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
});
