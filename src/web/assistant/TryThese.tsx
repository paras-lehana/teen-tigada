/**
 * "Try these": one curated question per tool, so between them they show everything the assistant
 * does.
 *
 * Responsibility: a collapsible list (a native <details>, closed at first) of buttons, each
 * with what it shows off underneath; pressing one sends it. Boundary: the prompts are
 * assistant-words.ts's; the caller sends.
 */
import type { ReactElement } from 'react';
import { DEMO_PROMPTS } from './assistant-words.js';

export interface TryTheseProps {
  readonly disabled: boolean;
  readonly onPick: (text: string) => void;
}

export function TryThese({ disabled, onPick }: TryTheseProps): ReactElement {
  return (
    <details className="assistant-try">
      <summary className="assistant-try__summary">Try these</summary>
      <ul role="list" className="plain-list assistant-try__list">
        {DEMO_PROMPTS.map((prompt) => (
          <li key={prompt.text}>
            <button
              type="button"
              className="assistant-try__prompt"
              aria-disabled={disabled ? true : undefined}
              onClick={() => {
                if (!disabled) onPick(prompt.text);
              }}
            >
              <span>{prompt.text}</span>
              <span className="assistant-try__shows">{prompt.shows}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
