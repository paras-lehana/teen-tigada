/**
 * The chat panel's header: who is answering, the voice language, "New chat" and close.
 *
 * Responsibility: the dialog's label ("Trishund · Online", with a green dot that the word "Online"
 * repeats), the subtitle, an EN / हिं switch (two aria-pressed buttons in a labelled group) for
 * what the voice bot hears and speaks, "New chat" and a close button. Boundary: markup only.
 */
import type { ReactElement } from 'react';
import type { VoiceLanguage } from '../../core/schemas/index.js';
import { ASSISTANT_NAME, PANEL_SUBTITLE } from './assistant-words.js';
import { TrishundFace } from './TrishundFace.js';

const LANGUAGES: readonly {
  readonly id: VoiceLanguage;
  readonly short: string;
  readonly name: string;
  readonly lang: string;
}[] = [
  { id: 'en-IN', short: 'EN', name: 'English', lang: 'en-IN' },
  { id: 'hi-IN', short: 'हिं', name: 'Hindi', lang: 'hi-IN' },
];

export interface PanelHeaderProps {
  readonly titleId: string;
  readonly language: VoiceLanguage;
  readonly onLanguage: (language: VoiceLanguage) => void;
  readonly onNewChat: () => void;
  readonly onClose: () => void;
}

export function PanelHeader({
  titleId,
  language,
  onLanguage,
  onNewChat,
  onClose,
}: PanelHeaderProps): ReactElement {
  return (
    <div className="assistant-panel__header">
      <div className="assistant-panel__who">
        <span className="assistant-panel__face">
          <TrishundFace />
          <span className="assistant-online-dot" />
        </span>
        <div>
          <h2 id={titleId} className="assistant-panel__title">
            {ASSISTANT_NAME} · Online
          </h2>
          <p className="assistant-panel__subtitle">{PANEL_SUBTITLE}</p>
        </div>
        <button
          type="button"
          className="assistant-icon-button assistant-panel__close"
          aria-label="Close the assistant"
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div className="assistant-panel__tools">
        <div className="assistant-lang" role="group" aria-label="Voice language">
          {LANGUAGES.map((option) => (
            <button
              key={option.id}
              type="button"
              className="assistant-lang__option"
              aria-pressed={language === option.id}
              onClick={() => {
                onLanguage(option.id);
              }}
            >
              <span lang={option.lang}>{option.short}</span>{' '}
              <span className="visually-hidden">({option.name})</span>
            </button>
          ))}
        </div>
        <button type="button" className="assistant-text-button" onClick={onNewChat}>
          New chat
        </button>
      </div>
    </div>
  );
}
