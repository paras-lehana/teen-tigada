/**
 * A reply's light formatting, read as data: lines, "- " bullets and **bold**.
 *
 * Responsibility: split a reply into paragraphs (a blank line starts a new one; single newlines
 * stay as line breaks) and bullet lists ("- ", "• " or "* " at the start of a line), and each line
 * into plain and bold runs. Boundary: pure; RichText.tsx renders the result as React text and
 * elements, never as HTML, so a reply can never inject markup.
 */

export interface InlineRun {
  readonly text: string;
  readonly bold: boolean;
}

export interface TextBlock {
  readonly kind: 'paragraph' | 'list';
  /** Lines of a paragraph (joined by line breaks) or the items of a list. */
  readonly lines: readonly (readonly InlineRun[])[];
}

const BULLET = /^[-•*]\s+/;
const BOLD = /\*\*(.+?)\*\*/;

/**
 * One line's plain and bold runs; an unmatched "**" stays as typed.
 * @example
 * inlineRuns('Food is **₹60,000**'); // [{ text: 'Food is ', bold: false }, { text: '₹60,000', bold: true }]
 */
export function inlineRuns(line: string): InlineRun[] {
  return line
    .split(BOLD)
    .map((text, index) => ({ text, bold: index % 2 === 1 }))
    .filter((run) => run.text !== '');
}

/**
 * A reply as paragraphs and lists.
 * @example
 * blocksOf('Two fixes:\n- move lunch\n- add a tent').map((block) => block.kind); // ['paragraph', 'list']
 */
export function blocksOf(text: string): TextBlock[] {
  const blocks: { kind: TextBlock['kind']; lines: InlineRun[][] }[] = [];
  let joinable = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '') {
      joinable = false;
      continue;
    }
    const bullet = BULLET.exec(line);
    const kind = bullet === null ? 'paragraph' : 'list';
    const runs = inlineRuns(bullet === null ? line : line.slice(bullet[0].length));
    const last = blocks.at(-1);
    if (joinable && last?.kind === kind) last.lines.push(runs);
    else blocks.push({ kind, lines: [runs] });
    joinable = true;
  }
  return blocks;
}
