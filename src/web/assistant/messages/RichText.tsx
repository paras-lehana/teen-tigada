/**
 * A reply's words with their line breaks, bullet lists and bold, rendered as React elements.
 *
 * Responsibility: paragraphs with <br> between lines, <ul> for bullets, <strong> for **bold**.
 * Boundary: the parsing is rich-text.ts's; no HTML string is ever rendered (strict CSP, and a
 * reply is untrusted text).
 */
import { Fragment, type ReactElement } from 'react';
import { type InlineRun, blocksOf } from './rich-text.js';

function Runs({ runs }: { readonly runs: readonly InlineRun[] }): ReactElement {
  return (
    <>
      {runs.map((run, index) =>
        run.bold ? (
          <strong key={index}>{run.text}</strong>
        ) : (
          <Fragment key={index}>{run.text}</Fragment>
        ),
      )}
    </>
  );
}

export interface RichTextProps {
  readonly text: string;
}

export function RichText({ text }: RichTextProps): ReactElement {
  return (
    <div className="assistant-rich">
      {blocksOf(text).map((block, index) =>
        block.kind === 'list' ? (
          <ul key={index}>
            {block.lines.map((runs, item) => (
              <li key={item}>
                <Runs runs={runs} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={index}>
            {block.lines.map((runs, line) => (
              <Fragment key={line}>
                {line > 0 ? <br /> : null}
                <Runs runs={runs} />
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
