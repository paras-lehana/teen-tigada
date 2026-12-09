/**
 * An error the reader must know about, announced as an alert, with an optional retry.
 *
 * Responsibility: show a failure in plain words in the danger style (mark plus words, not colour
 * alone) and offer the one action that may fix it. Boundary: the message is already user-safe
 * (lib/api.ts); focus is not moved, so the reader stays where they were.
 */
import type { ReactElement } from 'react';
import { Button } from './Button.js';

export interface ErrorNoticeProps {
  readonly message: string;
  /** When given, a "Try again" button runs it. */
  readonly onRetry?: (() => void) | undefined;
  readonly retryLabel?: string;
}

export function ErrorNotice({
  message,
  onRetry,
  retryLabel = 'Try again',
}: ErrorNoticeProps): ReactElement {
  return (
    <div className="notice notice--error">
      <p role="alert">
        <strong>Something went wrong.</strong> {message}
      </p>
      {onRetry === undefined ? null : (
        <div>
          <Button onClick={onRetry}>{retryLabel}</Button>
        </div>
      )}
    </div>
  );
}
