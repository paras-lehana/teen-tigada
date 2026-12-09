/**
 * The home page and its example job, as a reader uses them: the form opens empty, a sample fills
 * without running, an answer shows who wrote it and takes focus, a problem is tied to the box,
 * errors are announced with a retry, and a busy submit stays focusable.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PRODUCT } from '../../core/product.js';
import { EMPTY_INPUT_MESSAGE } from '../example/use-summarise.js';
import { NETWORK_ERROR_MESSAGE } from '../lib/api.js';
import {
  firstSample,
  geminiAnswer,
  jsonResponse,
  offlineAnswer,
  renderApp,
  sentBody,
  stubFetch,
} from './helpers.js';

const BOX = 'Text to summarise';
const SUBMIT = 'Summarise';
const RATE_LIMITED_WORDS = 'You are going a little fast. Please wait a moment and try again.';

/** Renders home, fills the first sample and returns the user driving it. */
async function homeWithSample(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  renderApp('/');
  await user.click(screen.getByRole('button', { name: firstSample().label }));
  return user;
}

describe('home page', () => {
  it('opens with the product name, an empty box and no answer', () => {
    stubFetch();
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(PRODUCT.name);
    expect(screen.getByLabelText(BOX)).toHaveValue('');
    expect(screen.getByText('Your summary will appear here.')).toBeInTheDocument();
    expect(screen.queryByText(/with Gemini|Offline helper/)).not.toBeInTheDocument();
    expect(document.title).toBe(`Home · ${PRODUCT.name}`);
  });

  it('fills a sample without running it, and says so', async () => {
    const fetchMock = stubFetch();
    await homeWithSample();
    expect(screen.getByLabelText(BOX)).toHaveValue(firstSample().text);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/added to the text box/);
  });

  it('shows the answer with its provenance, focuses its heading and explains it', async () => {
    const fetchMock = stubFetch(jsonResponse(geminiAnswer()));
    const user = await homeWithSample();
    await user.click(screen.getByRole('button', { name: SUBMIT }));

    const heading = await screen.findByRole('heading', { name: 'Summary' });
    expect(heading).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledWith('/api/example/summarise', expect.anything());
    expect(sentBody(fetchMock)).toEqual({ text: firstSample().text });
    expect(
      screen.getByText('Summarised with Gemini · gemini-3.5-flash-lite · 1.2 s'),
    ).toBeInTheDocument();
    // The offline twin's headline is also its first point, so match the headline's own element.
    expect(
      screen.getByText(geminiAnswer().summary.headline, { selector: 'strong' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Summary ready.');

    await user.click(screen.getByText('Why this?'));
    expect(
      screen.getByText('Hidden before the AI saw the text: 1 phone number.'),
    ).toBeInTheDocument();
  });

  it('labels an offline answer as the offline helper', async () => {
    stubFetch(jsonResponse(offlineAnswer()));
    const user = await homeWithSample();
    await user.click(screen.getByRole('button', { name: SUBMIT }));
    expect(
      await screen.findByText('Offline helper · the AI model was not available'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No personal numbers or addresses were found to hide.'),
    ).toBeInTheDocument();
  });

  it('ties an empty-box problem to the box, moves focus there and sends nothing', async () => {
    const fetchMock = stubFetch();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: SUBMIT }));

    const box = screen.getByLabelText(BOX);
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(expect.stringContaining(EMPTY_INPUT_MESSAGE));
    expect(box).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(box, 'Rent is due on the 5th.');
    expect(box).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(EMPTY_INPUT_MESSAGE)).not.toBeInTheDocument();
  });

  it('announces a server error in its own words and retries the same text', async () => {
    const fetchMock = stubFetch(
      jsonResponse({ error: { code: 'RATE_LIMITED', message: RATE_LIMITED_WORDS } }, 429),
      jsonResponse(offlineAnswer()),
    );
    const user = await homeWithSample();
    await user.click(screen.getByRole('button', { name: SUBMIT }));

    expect(await screen.findByRole('alert')).toHaveTextContent(RATE_LIMITED_WORDS);
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentBody(fetchMock, 1)).toEqual(sentBody(fetchMock, 0));
  });

  it('says a network failure in words, not a code', async () => {
    const fetchMock = stubFetch();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const user = await homeWithSample();
    await user.click(screen.getByRole('button', { name: SUBMIT }));
    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
  });

  it('keeps a busy submit focusable and ignores a second press', async () => {
    let release: (response: Response) => void = () => undefined;
    const fetchMock = stubFetch();
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
    );
    const user = await homeWithSample();
    const submit = screen.getByRole('button', { name: SUBMIT });
    await user.click(submit);

    expect(submit).toHaveAttribute('aria-disabled', 'true');
    expect(submit).toBeEnabled();
    expect(submit).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Summarising your text…');
    await user.click(submit);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    release(jsonResponse(offlineAnswer()));
    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(submit).not.toHaveAttribute('aria-disabled');
  });
});
