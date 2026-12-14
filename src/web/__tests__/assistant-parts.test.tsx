/**
 * The assistant's pure parts: reply formatting, the thread's history and cap, mapping a form
 * fill onto the form, voice formats, the page name, the recording clock, the busy words and the
 * request guard that keeps an over-long question in the browser.
 */
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_ASSISTANT_HISTORY } from '../../core/schemas/index.js';
import { askAssistant } from '../assistant/assistant-api.js';
import {
  BUSY_EVERY_MS,
  BUSY_WORDS,
  TOO_LONG_QUESTION,
  starterChips,
} from '../assistant/assistant-words.js';
import { pageOf } from '../assistant/context.js';
import { formValuesFrom } from '../assistant/page-actions.js';
import { blocksOf, inlineRuns } from '../assistant/messages/rich-text.js';
import { RichText } from '../assistant/messages/RichText.js';
import { type ChatMessage, capThread, historyOf } from '../assistant/thread.js';
import { TypingBubble } from '../assistant/messages/TypingBubble.js';
import { recordingClock } from '../assistant/voice/VoiceControls.js';
import { schemaMime } from '../assistant/voice/voice.js';
import { EMPTY_FORM } from '../planner/form/form-model.js';
import { replyFixture } from './assistant-helpers.js';
import { stubFetch } from './helpers.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('reply formatting', () => {
  it('splits bold runs and keeps an unmatched marker as typed', () => {
    expect(inlineRuns('Food is **₹60,000** now')).toEqual([
      { text: 'Food is ', bold: false },
      { text: '₹60,000', bold: true },
      { text: ' now', bold: false },
    ]);
    expect(inlineRuns('2 ** 3')).toEqual([{ text: '2 ** 3', bold: false }]);
  });

  it('groups lines into paragraphs and bullet lists', () => {
    const blocks = blocksOf('Two fixes:\nfirst this\n\n- move lunch\n• add a tent\nThen relax.');
    expect(blocks.map((block) => [block.kind, block.lines.length])).toEqual([
      ['paragraph', 2],
      ['list', 2],
      ['paragraph', 1],
    ]);
  });

  it('renders markup-looking text as text, never as HTML', () => {
    const { container } = render(<RichText text={'<img src=x onerror=alert(1)> **ok**'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('ok', { selector: 'strong' })).toBeInTheDocument();
  });
});

describe('thread', () => {
  it('sends at most the last 12 questions and answers, skipping errors', () => {
    const messages: ChatMessage[] = Array.from({ length: 20 }, (_, index) =>
      index % 2 === 0
        ? { id: `u${String(index)}`, role: 'user', text: `Question ${String(index)}`, via: 'text' }
        : { id: `a${String(index)}`, role: 'assistant', reply: replyFixture() },
    );
    const withError: ChatMessage[] = [...messages, { id: 'e', role: 'error', text: 'Busy.' }];
    const history = historyOf(withError);
    expect(history).toHaveLength(MAX_ASSISTANT_HISTORY);
    expect(history.at(-1)).toEqual({ role: 'assistant', text: 'Here is what I found.' });
    expect(capThread([...messages, ...messages])).toHaveLength(30);
  });
});

describe('form fill', () => {
  it('writes numbers as text and keeps the fields the reply did not set', () => {
    const current = { ...EMPTY_FORM, notes: 'Vegetarian', venue: 'outdoor' };
    const fill = { guests: 300, budget: 150_000, eventType: 'family_function' } as const;
    expect(formValuesFrom(fill, current)).toEqual({
      ...current,
      guests: '300',
      budget: '150000',
      eventType: 'family_function',
    });
  });
});

describe('small helpers', () => {
  it('names voice formats the server takes, and pages the assistant knows', () => {
    expect(schemaMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(schemaMime('audio/mp4;codecs=mp4a.40.2')).toBe('audio/mp4');
    expect(schemaMime('video/quicktime')).toBeUndefined();
    expect(pageOf('/')).toBe('home');
    expect(pageOf('/about/')).toBe('about');
    expect(pageOf('/passport')).toBe('passport');
    expect(pageOf('/nowhere')).toBe('other');
    expect(recordingClock(7)).toBe('0:07');
    expect(recordingClock(40)).toBe('0:40');
    expect(starterChips(true)).toContain('Will we stay in budget?');
  });

  it('keeps an over-long question in the browser with plain words', async () => {
    const fetchMock = stubFetch();
    const result = await askAssistant({ message: 'x'.repeat(1_300), history: [] });
    expect(result).toEqual({
      ok: false,
      error: { code: 'VALIDATION_FAILED', message: TOO_LONG_QUESTION, status: 0 },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('typing bubble', () => {
  it('moves through the team busy words, and stands still under reduced motion', () => {
    vi.useFakeTimers();
    const { unmount } = render(<TypingBubble />);
    expect(screen.getByText(BUSY_WORDS[0])).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(BUSY_EVERY_MS);
    });
    expect(screen.getByText(BUSY_WORDS[1])).toBeInTheDocument();
    unmount();

    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    render(<TypingBubble />);
    act(() => {
      vi.advanceTimersByTime(BUSY_EVERY_MS * 2);
    });
    expect(screen.getByText(BUSY_WORDS[0])).toBeInTheDocument();
  });
});
