/**
 * The question box: type and send, or press the mic and talk.
 *
 * Responsibility: a labelled text box (16 px on a phone, so iOS does not zoom; capped at core's
 * 1,200 characters), the mic (VoiceControls), a send button held back while an answer is on its
 * way, a status line for voice problems, and a one-line privacy note. Boundary: sending is the
 * caller's; recording is use-recorder.ts's (closing the panel drops a recording in progress).
 */
import { type ReactElement, type RefObject, type SubmitEvent, useId, useState } from 'react';
import { MAX_ASSISTANT_MESSAGE_CHARS } from '../../core/schemas/index.js';
import { ASSISTANT_NAME, PRIVACY_NOTE } from './assistant-words.js';
import { useRecorder } from './voice/use-recorder.js';
import type { VoiceClip } from './voice/voice.js';
import { RecordingBar, VoiceButton } from './voice/VoiceControls.js';

export interface ComposerProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly busy: boolean;
  readonly onAsk: (text: string) => void;
  readonly onVoice: (clip: VoiceClip) => void;
}

export function Composer({ inputRef, busy, onAsk, onVoice }: ComposerProps): ReactElement {
  const [text, setText] = useState('');
  const recorder = useRecorder(onVoice);
  const inputId = useId();

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy || text.trim() === '') return;
    onAsk(text);
    setText('');
  }

  return (
    <div className="assistant-composer">
      {recorder.recording ? (
        <RecordingBar seconds={recorder.seconds} onStop={recorder.stop} />
      ) : null}
      <form className="assistant-composer__form" onSubmit={submit}>
        <label htmlFor={inputId} className="visually-hidden">
          Ask {ASSISTANT_NAME}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className="assistant-composer__input"
          type="text"
          value={text}
          maxLength={MAX_ASSISTANT_MESSAGE_CHARS}
          autoComplete="off"
          enterKeyHint="send"
          placeholder="Ask, plan or change…"
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <VoiceButton recorder={recorder} busy={busy} />
        <button
          type="submit"
          className="assistant-icon-button assistant-send"
          aria-disabled={busy ? true : undefined}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M4 12h14M12 5l7 7-7 7" />
          </svg>
          <span className="visually-hidden">Send</span>
        </button>
      </form>
      <p className="assistant-composer__problem" role="status">
        {recorder.problem ?? ''}
      </p>
      <p className="assistant-composer__note">{PRIVACY_NOTE}</p>
    </div>
  );
}
