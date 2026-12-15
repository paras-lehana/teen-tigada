/**
 * Voice in the assistant: without MediaRecorder the mic explains itself and typing still works;
 * with a (fake) recorder a spoken question goes to /api/assistant/voice in the chosen language,
 * the transcript shows as the reader's words and the spoken answer plays; a reply can be read
 * aloud on request.
 */
import { within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_UNSUPPORTED } from '../assistant/assistant-words.js';
import { stopSpeech } from '../assistant/voice/audio.js';
import {
  askTyped,
  clearPageApis,
  openAssistant,
  renderAssistant,
  replyFixture,
  stubPageApis,
  voiceReplyFixture,
} from './assistant-helpers.js';
import { jsonResponse, sentBody, stubFetch } from './helpers.js';

const CLIP_TEXT = 'voice-bytes';

/** A MediaRecorder that records CLIP_TEXT and stops on request. */
class FakeRecorder extends EventTarget {
  static isTypeSupported(type: string): boolean {
    return type === 'audio/webm;codecs=opus';
  }

  state: RecordingState = 'inactive';
  readonly mimeType: string;

  constructor(_stream: unknown, options: MediaRecorderOptions = {}) {
    super();
    this.mimeType = options.mimeType ?? '';
  }

  start(): void {
    this.state = 'recording';
  }

  stop(): void {
    this.state = 'inactive';
    const data = Object.assign(new Event('dataavailable'), {
      data: new Blob([CLIP_TEXT], { type: 'audio/webm' }),
    });
    this.dispatchEvent(data);
    this.dispatchEvent(new Event('stop'));
  }
}

const trackStop = vi.fn();
const created = vi.fn(() => 'blob:trishund');
const revoked = vi.fn();

function stubVoiceApis(): void {
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: trackStop }] }) },
  });
}

beforeEach(() => {
  stubPageApis();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: created });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoked });
});

afterEach(() => {
  stopSpeech();
  clearPageApis();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('assistant voice', () => {
  it('explains plainly when the browser cannot record, and typing still works', async () => {
    const fetchMock = stubFetch(jsonResponse(replyFixture({ reply: 'Typed answer.' })));
    const user = userEvent.setup();
    renderAssistant();
    const panel = await openAssistant(user);
    const mic = within(panel).getByRole('button', { name: 'Ask by voice' });
    expect(mic).toHaveAttribute('aria-disabled', 'true');
    expect(mic).toHaveAttribute('aria-pressed', 'false');

    await user.click(mic);
    expect(within(panel).getByRole('status')).toHaveTextContent(VOICE_UNSUPPORTED);
    await askTyped(user, 'Hello');
    expect(await within(panel).findByText('Typed answer.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/assistant/chat', expect.anything());
  });

  it('records a question, sends it in Hindi, shows what was heard and plays the answer', async () => {
    stubVoiceApis();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const fetchMock = stubFetch(
      jsonResponse(voiceReplyFixture({ reply: 'Bilkul, plan banate hain.', audio: 'SUQz' })),
    );
    const user = userEvent.setup();
    renderAssistant();
    const panel = await openAssistant(user);
    const hindi = within(panel).getByRole('button', { name: 'हिं (Hindi)' });
    await user.click(hindi);
    expect(hindi).toHaveAttribute('aria-pressed', 'true');

    const mic = within(panel).getByRole('button', { name: 'Ask by voice' });
    await user.click(mic);
    expect(mic).toHaveAttribute('aria-pressed', 'true');
    expect(await within(panel).findByText('Recording 0:00 of 0:40')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Stop and send' }));

    expect(await within(panel).findByText('Bilkul, plan banate hain.')).toBeInTheDocument();
    expect(within(panel).getByText('namaste')).toBeInTheDocument();
    expect(within(panel).getByText('You said:', { exact: false })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/assistant/voice', expect.anything());
    expect(sentBody(fetchMock)).toMatchObject({
      audio: btoa(CLIP_TEXT),
      mime: 'audio/webm',
      language: 'hi-IN',
      history: [],
    });
    expect(trackStop).toHaveBeenCalled();
    expect(created).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('reads a reply aloud on request, and says so when it cannot', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const fetchMock = stubFetch(
      jsonResponse(replyFixture({ reply: 'Your plan is ready.' })),
      jsonResponse({ audio: 'SUQz' }),
      jsonResponse({ error: { code: 'UNAVAILABLE', message: 'Speech is resting.' } }, 503),
    );
    const user = userEvent.setup();
    renderAssistant();
    const panel = await openAssistant(user);
    await askTyped(user, 'Status?');
    const speak = await within(panel).findByRole('button', { name: 'Read this reply aloud' });

    await user.click(speak);
    expect(sentBody(fetchMock, 1)).toEqual({ text: 'Your plan is ready.', language: 'en-IN' });
    await vi.waitFor(() => {
      expect(play).toHaveBeenCalledTimes(1);
    });

    await user.click(speak);
    expect(await within(panel).findByText('I could not read this aloud right now.')).toBeVisible();
  });
});
