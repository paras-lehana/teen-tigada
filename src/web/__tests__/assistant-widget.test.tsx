/**
 * The assistant widget as a person uses it: open, close and focus; starter chips; an answer with
 * its card, source, votes and follow-ups; the typing bubble; a polite error with a retry; and the
 * thread kept for the tab with "New chat".
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUSY_WORDS, LAUNCHER_LABEL, TOO_MANY_QUESTIONS } from '../assistant/assistant-words.js';
import { THREAD_STORAGE_KEY } from '../assistant/thread.js';
import {
  askTyped,
  clearPageApis,
  openAssistant,
  QUESTION_BOX,
  renderAssistant,
  replyFixture,
  stubPageApis,
} from './assistant-helpers.js';
import { jsonResponse, sentBody, stubFetch } from './helpers.js';

beforeEach(stubPageApis);
afterEach(clearPageApis);

describe('assistant: open and close', () => {
  it('opens a labelled dialog with focus in the question box; Escape closes it to the launcher', async () => {
    const user = userEvent.setup();
    renderAssistant();
    const launcher = screen.getByRole('button', { name: LAUNCHER_LABEL });
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
    expect(document.documentElement).toHaveClass('has-assistant');

    const panel = await openAssistant(user);
    expect(launcher).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel).getByRole('textbox', { name: QUESTION_BOX })).toHaveFocus();
    expect(within(panel).getByText('Ask, plan, change, or talk')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(launcher).toHaveFocus();
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on Escape while focus is on the page, leaving focus there; Close returns to the launcher', async () => {
    const user = userEvent.setup();
    renderAssistant({ extra: <button type="button">Page control</button> });
    await openAssistant(user);
    const pageControl = screen.getByRole('button', { name: 'Page control' });
    await user.click(pageControl);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(pageControl).toHaveFocus();

    const panel = await openAssistant(user);
    await user.click(within(panel).getByRole('button', { name: 'Close the assistant' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: LAUNCHER_LABEL })).toHaveFocus();
  });
});

describe('assistant: asking', () => {
  it('sends a starter chip and shows the answer with its card, source, votes and follow-ups', async () => {
    const fetchMock = stubFetch(
      jsonResponse(
        replyFixture({
          reply: 'I can **plan** and check.\n- Fill the form\n- Run a Plan B drill',
          tool: 'faq',
          card: {
            title: 'What I can do',
            lines: ['Plan an event', 'Check the budget'],
            tone: 'ok',
          },
          suggestions: ['Plan a wedding sangeet'],
        }),
      ),
    );
    const user = userEvent.setup();
    renderAssistant();
    const panel = await openAssistant(user);
    await user.click(within(panel).getByRole('button', { name: 'What can you do?' }));

    expect(fetchMock).toHaveBeenCalledWith('/api/assistant/chat', expect.anything());
    // The starter chips go away once the thread starts; focus stays in the panel.
    expect(panel).toContainElement(
      document.activeElement instanceof HTMLElement ? document.activeElement : null,
    );
    expect(sentBody(fetchMock)).toEqual({
      message: 'What can you do?',
      history: [],
      context: { page: 'home' },
    });
    const log = within(panel).getByRole('log', { name: 'Conversation' });
    expect(await within(log).findByText('plan', { selector: 'strong' })).toBeInTheDocument();
    expect(within(log).getByText('Run a Plan B drill', { selector: 'li' })).toBeInTheDocument();
    expect(within(log).getByText('What I can do')).toBeInTheDocument();
    expect(within(log).getByText('Looks good')).toBeInTheDocument();
    expect(within(log).getByText(/^Answered with Gemini/)).toBeInTheDocument();

    const helpful = within(log).getByRole('button', { name: 'Helpful' });
    await user.click(helpful);
    expect(helpful).toHaveAttribute('aria-pressed', 'true');
    await user.click(helpful);
    expect(helpful).toHaveAttribute('aria-pressed', 'false');

    const followUps = within(log).getByRole('list', { name: 'Follow-up questions' });
    expect(within(followUps).getByRole('button', { name: 'Plan a wedding sangeet' })).toBeVisible();
    expect(
      within(panel).queryByRole('list', { name: 'Starter questions' }),
    ).not.toBeInTheDocument();
  });

  it('shows the team busy words while the answer is on its way', async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetchMock = stubFetch();
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
    );
    const user = userEvent.setup();
    renderAssistant();
    await openAssistant(user);
    await askTyped(user, 'Will we stay in budget?');

    expect(await screen.findByText(BUSY_WORDS[0])).toBeInTheDocument();
    expect(screen.getByText('Trishund is answering…')).toHaveClass('visually-hidden');
    answer(jsonResponse(replyFixture({ reply: 'Yes, with ₹6,000 to spare.' })));
    expect(await screen.findByText('Yes, with ₹6,000 to spare.')).toBeInTheDocument();
    expect(screen.queryByText(BUSY_WORDS[0])).not.toBeInTheDocument();
  });

  it('says "too many questions" politely on 429 and sends the same question again on retry', async () => {
    const fetchMock = stubFetch(
      jsonResponse({ error: { code: 'RATE_LIMITED', message: 'Slow down.' } }, 429),
      jsonResponse(replyFixture({ reply: 'Back again.' })),
    );
    const user = userEvent.setup();
    renderAssistant();
    await openAssistant(user);
    await askTyped(user, 'Plan a fest');

    expect(await screen.findByText(TOO_MANY_QUESTIONS)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back again.')).toBeInTheDocument();
    expect(screen.queryByText(TOO_MANY_QUESTIONS)).not.toBeInTheDocument();
    expect(sentBody(fetchMock, 1)).toMatchObject({ message: 'Plan a fest', history: [] });
  });

  it('keeps the thread for the tab, sends it as history, and starts afresh on New chat', async () => {
    window.sessionStorage.setItem(
      THREAD_STORAGE_KEY,
      JSON.stringify([
        { id: 'm1', role: 'user', text: 'Hello', via: 'text' },
        { id: 'm2', role: 'assistant', reply: replyFixture({ reply: 'Hi there.' }), vote: 'up' },
        { id: 'm3', role: 'error', text: 'The server was busy.' },
      ]),
    );
    const fetchMock = stubFetch(jsonResponse(replyFixture({ reply: 'Next answer.' })));
    const user = userEvent.setup();
    renderAssistant();
    const panel = await openAssistant(user);
    expect(within(panel).getByText('Hello')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Helpful' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await askTyped(user, 'And then?');
    expect(await within(panel).findByText('Next answer.')).toBeInTheDocument();
    expect(sentBody(fetchMock)).toMatchObject({
      history: [
        { role: 'user', text: 'Hello' },
        { role: 'assistant', text: 'Hi there.' },
      ],
    });

    await user.click(within(panel).getByRole('button', { name: 'New chat' }));
    expect(within(panel).queryByText('Hello')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(window.sessionStorage.getItem(THREAD_STORAGE_KEY)).toBeNull();
    });
  });

  it('drops a broken saved thread instead of failing', async () => {
    window.sessionStorage.setItem(THREAD_STORAGE_KEY, '{"not":"a thread"');
    const user = userEvent.setup();
    renderAssistant();
    const panel = await openAssistant(user);
    expect(within(panel).getByRole('list', { name: 'Starter questions' })).toBeInTheDocument();
  });
});
