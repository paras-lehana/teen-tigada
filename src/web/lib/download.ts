/**
 * Saving text as a file from the browser.
 *
 * Responsibility: turn a string into a downloaded .txt through a Blob and a temporary object URL,
 * released afterwards. Boundary: the only module that creates object URLs; no server round trip,
 * so the plan never leaves the reader's device on download.
 */

/** Browsers read the object URL during the click; releasing it a moment later is safe. */
const REVOKE_DELAY_MS = 1_000;

/**
 * Downloads `text` as a plain-text file named `filename`.
 * @example
 * downloadText('plan.txt', 'Schedule: …');
 */
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_DELAY_MS);
}
