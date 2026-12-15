/**
 * The conversation: the reader's questions, Trishund's answers, polite errors and the typing
 * bubble, in a polite live log.
 *
 * Responsibility: one list item per message (a voice question is marked as said, not typed);
 * only the newest answer shows its follow-up chips, and only the newest error its retry.
 * Boundary: markup only; an answer's parts are ReplyBubble's.
 */
import type { ReactElement } from 'react';
import type { VoiceLanguage } from '../../../core/schemas/index.js';
import { ReplyBubble } from './ReplyBubble.js';
import type { UserMessage } from '../thread.js';
import { TypingBubble } from './TypingBubble.js';
import type { AssistantController } from '../use-assistant.js';

function UserBubble({ message }: { readonly message: UserMessage }): ReactElement {
  const voice = message.via === 'voice';
  return (
    <div className="assistant-msg assistant-msg--user">
      <span className="visually-hidden">{voice ? 'You said: ' : 'You asked: '}</span>
      {voice ? (
        <span className="assistant-msg__via" aria-hidden="true">
          🎙{' '}
        </span>
      ) : null}
      <span className="assistant-msg__text">{message.text}</span>
    </div>
  );
}

interface ErrorBubbleProps {
  readonly text: string;
  readonly canRetry: boolean;
  readonly onRetry: () => void;
}

function ErrorBubble({ text, canRetry, onRetry }: ErrorBubbleProps): ReactElement {
  return (
    <div className="assistant-msg assistant-msg--error">
      <p>{text}</p>
      {canRetry ? (
        <button type="button" className="assistant-text-button" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export interface MessageListProps {
  readonly assistant: AssistantController;
  readonly language: VoiceLanguage;
  /** Sends a follow-up chip's question. */
  readonly onPick: (text: string) => void;
  readonly onPlanNow: () => boolean;
}

export function MessageList({
  assistant,
  language,
  onPick,
  onPlanNow,
}: MessageListProps): ReactElement {
  const { messages, busy, canRetry } = assistant;
  const newestAnswer = messages.findLast((message) => message.role === 'assistant')?.id;
  const lastIndex = messages.length - 1;

  return (
    <div className="assistant-log" role="log" aria-live="polite" aria-label="Conversation">
      <ul role="list" className="plain-list assistant-log__list">
        {messages.map((message, index) => (
          <li key={message.id}>
            {message.role === 'user' ? <UserBubble message={message} /> : null}
            {message.role === 'assistant' ? (
              <ReplyBubble
                message={message}
                latest={message.id === newestAnswer && index === lastIndex}
                busy={busy}
                language={language}
                onAsk={onPick}
                onVote={assistant.vote}
                onPlanNow={onPlanNow}
              />
            ) : null}
            {message.role === 'error' ? (
              <ErrorBubble
                text={message.text}
                canRetry={canRetry && index === lastIndex}
                onRetry={assistant.retry}
              />
            ) : null}
          </li>
        ))}
        {busy ? (
          <li>
            <TypingBubble />
          </li>
        ) : null}
      </ul>
    </div>
  );
}
