/**
 * Printing one part of a tab on its own: the poster or the plan passport.
 *
 * Responsibility: while printing, render the part as a sheet at the end of <body> and mark <html>,
 * so the print rules in toolkit-b.css put only that sheet on paper, whatever the page around it
 * hides from print; the mark and the sheet go when the browser says printing has ended.
 * Boundary: the sheet's content is the caller's; nothing is sent anywhere.
 */
import { type ReactElement, type ReactNode, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';

/** The class on <html> while a sheet prints; toolkit-b.css hides everything else on paper. */
const SHEET_PRINT_CLASS = 'printing-sheet';

export interface PrintSheetControl {
  /** True from the click until the browser's print dialog closes. */
  readonly printing: boolean;
  readonly print: () => void;
}

/**
 * The print action for one sheet.
 * @example
 * const { printing, print } = usePrintSheet();
 */
export function usePrintSheet(): PrintSheetControl {
  const [printing, setPrinting] = useState(false);
  function print(): void {
    // The sheet must be in the page before the browser takes its snapshot for paper.
    flushSync(() => {
      setPrinting(true);
    });
    const root = document.documentElement;
    root.classList.add(SHEET_PRINT_CLASS);
    window.addEventListener(
      'afterprint',
      () => {
        root.classList.remove(SHEET_PRINT_CLASS);
        setPrinting(false);
      },
      { once: true },
    );
    window.print();
  }
  return { printing, print };
}

export interface PrintSheetProps {
  readonly printing: boolean;
  readonly children: ReactNode;
}

/** The sheet itself: nothing on screen, and the only thing on paper while `printing`. */
export function PrintSheet({ printing, children }: PrintSheetProps): ReactElement | null {
  return printing
    ? createPortal(<div className="print-sheet">{children}</div>, document.body)
    : null;
}
