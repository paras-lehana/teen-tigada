/**
 * The kit's poster: a printable card drawn from core's poster copy.
 *
 * Responsibility: the headline, the date-time-venue line, the programme highlights and the call
 * to action on a card styled with the palette's tokens; Copy for the plain text, and Print, which
 * puts the card alone on the page (PrintSheet). Boundary: display only; the words are core's.
 */
import type { ReactElement } from 'react';
import type { PosterCopy } from '../../../core/tools/event-kit.js';
import { Button } from '../../components/Button.js';
import { CopyButton } from './KitActions.js';
import { PrintSheet, usePrintSheet } from './PrintSheet.js';
import { posterText } from './share-text.js';

function PosterCard({ poster }: { readonly poster: PosterCopy }): ReactElement {
  return (
    <article className="poster" aria-label="Poster preview">
      <p className="poster__kicker">You are invited</p>
      <p className="poster__headline">{poster.headline}</p>
      <p className="poster__subline">{poster.subline}</p>
      {poster.details.length === 0 ? null : (
        <ul className="poster__details plain-list" role="list">
          {poster.details.map((line, index) => (
            <li key={`${line}:${String(index)}`}>{line}</li>
          ))}
        </ul>
      )}
      <p className="poster__cta">{poster.cta}</p>
    </article>
  );
}

export interface PosterPartProps {
  readonly poster: PosterCopy;
  readonly onNotice: (message: string) => void;
}

export function PosterPart({ poster, onNotice }: PosterPartProps): ReactElement {
  const { printing, print } = usePrintSheet();
  return (
    <details className="kit-part">
      <summary className="kit-part__title">Poster</summary>
      <PosterCard poster={poster} />
      <div className="button-row">
        <CopyButton
          text={posterText(poster)}
          label="Copy poster text"
          copied="Poster text copied."
          onNotice={onNotice}
        />
        <Button onClick={print}>Print poster</Button>
      </div>
      <PrintSheet printing={printing}>
        <PosterCard poster={poster} />
      </PrintSheet>
    </details>
  );
}
