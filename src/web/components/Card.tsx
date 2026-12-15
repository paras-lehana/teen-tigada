/**
 * A raised panel, optionally a titled section.
 *
 * Responsibility: one surface style; with a title it becomes a <section> named by its own
 * heading (aria-labelledby), so it is a landmark-like region screen readers can list. Boundary:
 * layout only; the caller supplies the content and picks the heading level that fits the page.
 */
import { type ReactElement, type ReactNode, useId } from 'react';

export interface CardProps {
  /** The section's id, when a link elsewhere jumps to it. */
  readonly id?: string;
  readonly title?: string | undefined;
  /** h2 under a page's h1, h3 inside another section. */
  readonly headingLevel?: 2 | 3;
  readonly children: ReactNode;
}

export function Card({ id, title, headingLevel = 2, children }: CardProps): ReactElement {
  const headingId = useId();
  if (title === undefined) return <div className="card">{children}</div>;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section id={id} className="card" aria-labelledby={headingId}>
      <Heading id={headingId}>{title}</Heading>
      {children}
    </section>
  );
}
