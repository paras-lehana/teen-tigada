/**
 * Copy, send on WhatsApp or download one piece of text a tool made (a message, a letter).
 *
 * Responsibility: a row of 44 px actions for one text: Copy (always), "Send on WhatsApp" (a
 * wa.me link that opens in a new tab with the text filled in) and Download as a .txt file. The
 * visible words stay short ("Copy"); a visually hidden part names what is shared, so a list of
 * messages never has ten buttons called just "Copy". What happened is said through the
 * planner's live region. Boundary: nothing is sent by this file; the reader sends it.
 */
import type { ReactElement } from 'react';
import { Button } from '../components/Button.js';
import { downloadText } from '../lib/download.js';
import { WhatsAppLogo } from '../components/WhatsAppLogo.js';
import { ToolIcon } from './ToolIcon.js';

export interface ShareActionsProps {
  readonly text: string;
  /** What is shared, as a phrase after "Copy" ("the message for Volunteers"). */
  readonly what: string;
  readonly onNotice: (message: string) => void;
  /** Adds "Send on WhatsApp". */
  readonly whatsapp?: boolean;
  /** Adds "Download", saving the text under this file name. */
  readonly filename?: string;
}

export function ShareActions({
  text,
  what,
  onNotice,
  whatsapp = false,
  filename,
}: ShareActionsProps): ReactElement {
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      onNotice(`Copied ${what}.`);
    } catch {
      // A blocked clipboard (an insecure page, a denied permission): the text is on screen.
      onNotice('Copying did not work here. Select the text and copy it yourself.');
    }
  }

  function download(name: string): void {
    downloadText(name, text);
    onNotice(`Downloaded ${what} as a text file.`);
  }

  return (
    <div className="tool-share" role="group" aria-label={`Share ${what}`}>
      <Button onClick={copy}>
        <ToolIcon name="copy" />
        Copy <span className="visually-hidden">{what}</span>
      </Button>
      {whatsapp ? (
        <a
          className="button button--secondary"
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppLogo />
          Send on WhatsApp <span className="visually-hidden">({what}, opens in a new tab)</span>
        </a>
      ) : null}
      {filename === undefined ? null : (
        <Button onClick={() => download(filename)}>
          <ToolIcon name="download" />
          Download <span className="visually-hidden">{what}</span>
        </Button>
      )}
    </div>
  );
}
