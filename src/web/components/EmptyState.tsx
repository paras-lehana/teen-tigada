/**
 * The placeholder where a result will appear, before there is one.
 *
 * Responsibility: say what will show here and how to get it, so an empty panel never looks
 * broken. Boundary: static content; the caller swaps it for the result.
 */
import type { ReactElement, ReactNode } from 'react';

export interface EmptyStateProps {
  readonly title: string;
  readonly children?: ReactNode;
}

export function EmptyState({ title, children }: EmptyStateProps): ReactElement {
  return (
    <div className="empty-state">
      <p>
        <strong>{title}</strong>
      </p>
      {children}
    </div>
  );
}
