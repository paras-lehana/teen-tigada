/**
 * What the reader can do with the plan: copy, download, add to Google Calendar, share on WhatsApp
 * or print.
 *
 * Responsibility: five pill actions at 44 px, each with a small decorative icon (hidden from
 * screen readers, so the words stay the accessible name); Copy is the primary one. Copy and
 * Download use the plan's plain text; the calendar and WhatsApp actions are ordinary links that
 * open in a new tab; Print uses the print stylesheet. The outcome of Copy is announced through
 * the page's live region. Boundary: the text and the links are plan-text.ts's and plan-links.ts's;
 * nothing is sent anywhere by this file.
 */
import type { ReactElement } from 'react';
import { PRODUCT } from '../../../core/product.js';
import { Button } from '../../components/Button.js';
import { WhatsAppLogo } from '../../components/WhatsAppLogo.js';
import { downloadText } from '../../lib/download.js';
import type { TrioResult } from '../orchestrate.js';
import { calendarLink, whatsappLink } from './plan-links.js';
import { planToText } from './plan-text.js';

export const COPIED_WORDS = 'Plan copied to the clipboard.';
export const COPY_FAILED_WORDS = 'Copying did not work here. Use Download instead.';
export const DOWNLOADED_WORDS = 'Plan downloaded as a text file.';

/** Stroke paths on a 24 px grid, drawn in the button's own text colour. */
const ICON_PATHS = {
  copy: 'M9 9h11v12H9zM5 15H4V4h11v1',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
} as const;

function ActionIcon({ name }: { readonly name: keyof typeof ICON_PATHS }): ReactElement {
  return (
    <svg className="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

interface ExternalActionProps {
  readonly href: string;
  /** A line icon, or WhatsApp's own logo. */
  readonly icon: keyof typeof ICON_PATHS | 'whatsapp';
  /** Plain words only: the icon before them and the new-tab note after them complete the label. */
  readonly children: string;
}

/** A pill link that opens in a new tab and says so to screen readers. */
function ExternalAction({ href, icon, children }: ExternalActionProps): ReactElement {
  return (
    <a className="button button--secondary" href={href} target="_blank" rel="noopener noreferrer">
      {icon === 'whatsapp' ? <WhatsAppLogo /> : <ActionIcon name={icon} />}
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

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

  function print(): void {
    window.print();
  }

  return (
    <div className="plan-actions no-print" role="group" aria-label="Plan actions">
      <Button variant="primary" onClick={copy}>
        <ActionIcon name="copy" />
        Copy plan
      </Button>
      <Button onClick={download}>
        <ActionIcon name="download" />
        Download plan
      </Button>
      <ExternalAction href={calendarLink(result)} icon="calendar">
        Add to Google Calendar
      </ExternalAction>
      <ExternalAction href={whatsappLink(result, window.location.origin)} icon="whatsapp">
        Share on WhatsApp
      </ExternalAction>
      <Button onClick={print}>
        <ActionIcon name="print" />
        Print
      </Button>
    </div>
  );
}
