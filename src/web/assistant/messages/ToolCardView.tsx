/**
 * A tool's card inside an answer: a title and a few lines, with its tone in words.
 *
 * Responsibility: "Looks good", "Check this" or "Risk" before the title (the border colour
 * repeats it, never alone), then the lines as a list, and the figures' source as a link when the
 * card has one (the weather's). Boundary: markup only; the card comes from the server's tool call.
 */
import type { ReactElement } from 'react';
import type { ToolCard } from '../../../core/schemas/index.js';

type Tone = NonNullable<ToolCard['tone']>;

const TONE_WORDS: Readonly<Record<Tone, string>> = {
  ok: 'Looks good',
  warn: 'Check this',
  risk: 'Risk',
};

export interface ToolCardViewProps {
  readonly card: ToolCard;
}

export function ToolCardView({ card }: ToolCardViewProps): ReactElement {
  const tone = card.tone;
  return (
    <div className={`assistant-card assistant-card--${tone ?? 'plain'}`}>
      <p className="assistant-card__title">
        {tone === undefined ? null : (
          <span className="assistant-card__tone">{TONE_WORDS[tone]}</span>
        )}
        <strong>{card.title}</strong>
      </p>
      {card.lines.length === 0 ? null : (
        <ul className="assistant-card__lines">
          {card.lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
      {card.link === undefined ? null : (
        <p className="assistant-card__source">
          <a href={card.link.url} target="_blank" rel="noopener noreferrer">
            {card.link.label}
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </p>
      )}
    </div>
  );
}
