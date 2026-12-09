/**
 * What the reader can do with the plan: copy, download, add to Google Calendar, share on WhatsApp
 * or print.
 *
 * Responsibility: five actions at 44 px. Copy and Download use the plan's plain text; the
 * calendar and WhatsApp actions are ordinary links that open in a new tab; Print uses the print
 * stylesheet. The outcome of Copy is announced through the page's live region. Boundary: the
 * text and the links are plan-text.ts's and plan-links.ts's; nothing is sent anywhere by this file.
 */
import type { ReactElement } from 'react';
import { PRODUCT } from '../../../core/product.js';
import { Button } from '../../components/Button.js';
import { downloadText } from '../../lib/download.js';
import type { TrioResult } from '../orchestrate.js';
import { calendarLink, whatsappLink } from './plan-links.js';
import { planToText } from './plan-text.js';

export const COPIED_WORDS = 'Plan copied to the clipboard.';
export const COPY_FAILED_WORDS = 'Copying did not work here. Use Download instead.';
export const DOWNLOADED_WORDS = 'Plan downloaded as a text file.';

export interface PlanActionsProps {
  readonly result: TrioResult;
  /** Where the outcome of an action is announced (the page's one live region). */
  readonly onNotice: (words: string) => void;
}

export function PlanActions({ result, onNotice }: PlanActionsProps): ReactElement {
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(planToText(result));
      onNotice(COPIED_WORDS);
    } catch {
      // Blocked clipboard (an insecure page, a denied permission): point to the other way out.
      onNotice(COPY_FAILED_WORDS);
    }
  }

  function download(): void {
    downloadText(`${PRODUCT.slug}-plan-${result.event.date}.txt`, planToText(result));
    onNotice(DOWNLOADED_WORDS);
  }

  return (
    <div className="plan-actions no-print" role="group" aria-label="Plan actions">
      <Button onClick={copy}>Copy plan</Button>
      <Button onClick={download}>Download plan</Button>
      <a
        className="button button--secondary"
        href={calendarLink(result)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Add to Google Calendar<span className="visually-hidden"> (opens in a new tab)</span>
      </a>
      <a
        className="button button--secondary"
        href={whatsappLink(result)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Share on WhatsApp<span className="visually-hidden"> (opens in a new tab)</span>
      </a>
      <Button
        onClick={() => {
          window.print();
        }}
      >
        Print
      </Button>
    </div>
  );
}
