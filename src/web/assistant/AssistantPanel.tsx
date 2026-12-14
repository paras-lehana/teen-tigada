/**
 * The open chat panel: header, greeting with starter chips, "Try these", the conversation and
 * the composer.
 *
 * Responsibility: a labelled dialog (non-modal; a full-height sheet on a phone, assistant.css)
 * that puts focus in the question box when it opens and keeps the newest message in view.
 * Boundary: composition only; the conversation is use-assistant.ts's, the parts draw themselves.
 */
import { type ReactElement, type Ref, useEffect, useRef } from 'react';
import type { VoiceLanguage } from '../../core/schemas/index.js';
import { GREETING, starterChips } from './assistant-words.js';
import { Composer } from './Composer.js';
import { MessageList } from './messages/MessageList.js';
import { PanelHeader } from './PanelHeader.js';
import { SuggestionChips } from './messages/SuggestionChips.js';
import { TryThese } from './TryThese.js';
import type { AssistantController } from './use-assistant.js';

export interface AssistantPanelProps {
  readonly ref: Ref<HTMLDivElement>;
  readonly id: string;
  readonly assistant: AssistantController;
  /** A finished plan is on the page: the starter chips ask about it. */
  readonly hasPlan: boolean;
  readonly language: VoiceLanguage;
  readonly onLanguage: (language: VoiceLanguage) => void;
  readonly onPlanNow: () => boolean;
  readonly onClose: () => void;
}

export function AssistantPanel({
  ref,
  id,
  assistant,
  hasPlan,
  language,
  onLanguage,
  onPlanNow,
  onClose,
}: AssistantPanelProps): ReactElement {
  const titleId = `${id}-title`;
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const { messages, busy } = assistant;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const body = bodyRef.current;
    if (body !== null) body.scrollTop = body.scrollHeight;
  }, [messages.length, busy]);

  /** A chip or demo prompt: ask it and keep focus in the panel (the chip may go away). */
  function pick(text: string): void {
    assistant.ask(text);
    bodyRef.current?.focus({ preventScroll: true });
  }

  return (
    <div ref={ref} id={id} className="assistant-panel" role="dialog" aria-labelledby={titleId}>
      <PanelHeader
        titleId={titleId}
        language={language}
        onLanguage={onLanguage}
        onNewChat={assistant.newChat}
        onClose={onClose}
      />
      <div ref={bodyRef} className="assistant-panel__body" tabIndex={-1}>
        <div className="assistant-msg assistant-msg--bot assistant-greeting">
          <p>{GREETING}</p>
        </div>
        {messages.length === 0 ? (
          <SuggestionChips
            label="Starter questions"
            chips={starterChips(hasPlan)}
            disabled={busy}
            onPick={pick}
          />
        ) : null}
        <TryThese disabled={busy} onPick={pick} />
        <MessageList
          assistant={assistant}
          language={language}
          onPick={pick}
          onPlanNow={onPlanNow}
        />
      </div>
      <Composer
        inputRef={inputRef}
        busy={busy}
        onAsk={assistant.ask}
        onVoice={assistant.askVoice}
      />
    </div>
  );
}
