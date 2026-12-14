/**
 * The small buttons under an answer: read it aloud, 👍 and 👎.
 *
 * Responsibility: a speaker button that asks the server to speak the reply (in the panel's voice
 * language) and plays it, saying plainly when it cannot; two pressed/not-pressed votes, kept in
 * this tab only (pressing the chosen one again clears it). Boundary: speech goes through
 * assistant-api.ts and audio.ts; the vote is the caller's state.
 */
import { type ReactElement, useState } from 'react';
import type { VoiceLanguage } from '../../../core/schemas/index.js';
import { readAloud } from '../assistant-api.js';
import { SPEAK_FAILED } from '../assistant-words.js';
import { playSpeech } from '../voice/audio.js';
import type { Vote } from '../thread.js';

const SPEAKER_PATH = 'M4 9v6h4l5 4V5L8 9H4Zm12.5-1.5a5 5 0 0 1 0 9M15 10a2 2 0 0 1 0 4';

export interface ReplyToolsProps {
  readonly text: string;
  readonly vote: Vote | undefined;
  readonly language: VoiceLanguage;
  readonly onVote: (vote: Vote) => void;
}

export function ReplyTools({ text, vote, language, onVote }: ReplyToolsProps): ReactElement {
  const [speech, setSpeech] = useState<'idle' | 'loading' | 'failed'>('idle');

  async function speak(): Promise<void> {
    if (speech === 'loading') return;
    setSpeech('loading');
    const result = await readAloud(text, language);
    setSpeech(result.ok && playSpeech(result.value.audio) ? 'idle' : 'failed');
  }

  return (
    <div className="assistant-msg__tools">
      <button
        type="button"
        className="assistant-icon-button"
        aria-label="Read this reply aloud"
        aria-disabled={speech === 'loading' ? true : undefined}
        onClick={speak}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d={SPEAKER_PATH} />
        </svg>
      </button>
      <button
        type="button"
        className="assistant-vote"
        aria-label="Helpful"
        aria-pressed={vote === 'up'}
        onClick={() => {
          onVote('up');
        }}
      >
        <span aria-hidden="true">👍</span>
      </button>
      <button
        type="button"
        className="assistant-vote"
        aria-label="Not helpful"
        aria-pressed={vote === 'down'}
        onClick={() => {
          onVote('down');
        }}
      >
        <span aria-hidden="true">👎</span>
      </button>
      <p className="assistant-msg__hint" role="status">
        {speech === 'failed' ? SPEAK_FAILED : ''}
      </p>
    </div>
  );
}
