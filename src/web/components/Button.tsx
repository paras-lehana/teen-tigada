/**
 * A button with a busy guard.
 *
 * Responsibility: one look for actions (primary or secondary), at least 44 px, and a busy state
 * that uses aria-disabled instead of `disabled`, so a keyboard or screen-reader user who just
 * pressed it keeps focus on it and hears it is unavailable. Boundary: while busy, the click (and
 * the form submit it would start) is swallowed here; the caller decides what busy means.
 */
import type { ButtonHTMLAttributes, MouseEvent, ReactElement, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary';

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'className' | 'disabled' | 'aria-disabled' | 'children' | 'style'
>;

export interface ButtonProps extends NativeButtonProps {
  readonly variant?: ButtonVariant;
  /** True while the action runs: announced as unavailable, still focusable, clicks ignored. */
  readonly busy?: boolean;
  readonly children: ReactNode;
}

export function Button({
  variant = 'secondary',
  busy = false,
  type = 'button',
  onClick,
  children,
  ...rest
}: ButtonProps): ReactElement {
  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    if (busy) {
      // A submit button would still submit its form; stop that too.
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      {...rest}
      type={type}
      className={`button button--${variant}`}
      aria-disabled={busy ? true : undefined}
      onClick={handleClick}
    >
      {children}
    </button>
  );
}
