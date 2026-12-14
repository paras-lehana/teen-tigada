/**
 * The toolkit's two small actions: copy a text, and open a link in a new tab.
 *
 * Responsibility: a Copy button that puts one text on the clipboard and says so through the
 * planner's live region (or says how to copy by hand when the browser blocks the clipboard), and
 * a pill link that opens in a new tab and tells screen readers so. Boundary: the words, the text
 * and the address are the caller's; nothing leaves the device from here.
 */
import type { ReactElement, ReactNode } from 'react';
import { Button } from '../../components/Button.js';

/** Said when the browser refuses the clipboard (an insecure page, a denied permission). */
export const CLIPBOARD_BLOCKED_WORDS =
  'Copying did not work here. Select the text and copy it by hand.';

export interface CopyButtonProps {
  readonly text: string;
  /** The button's words, such as "Copy invite". */
  readonly label: string;
  /** Said once the text is on the clipboard, such as "Invite copied." */
  readonly copied: string;
  readonly onNotice: (message: string) => void;
  readonly primary?: boolean;
}

export function CopyButton({
  text,
  label,
  copied,
  onNotice,
  primary = false,
}: CopyButtonProps): ReactElement {
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      onNotice(copied);
    } catch {
      onNotice(CLIPBOARD_BLOCKED_WORDS);
    }
  }
  return (
    <Button variant={primary ? 'primary' : 'secondary'} onClick={copy}>
      {label}
    </Button>
  );
}

export interface NewTabLinkProps {
  readonly href: string;
  readonly children: ReactNode;
}

/** A secondary pill link to another site or page, opened in a new tab so the plan stays here. */
export function NewTabLink({ href, children }: NewTabLinkProps): ReactElement {
  return (
    <a className="button button--secondary" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
