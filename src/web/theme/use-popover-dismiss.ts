/**
 * Closing a small popover: Escape, a click outside it, or focus moving out of it.
 *
 * Responsibility: while `open`, listen on the document and call `onDismiss(true)` for Escape
 * (focus should go back to the button that opened it) and `onDismiss(false)` for a click or focus
 * outside `wrapper` (the reader's own click decides where focus goes). Escape is handled in the
 * capture phase and marked handled, so a dialog below (the assistant) does not close as well.
 * Boundary: events only; the caller owns the open state and the focus return.
 */
import { type RefObject, useEffect } from 'react';

/**
 * Dismisses the popover inside `wrapper` while it is open.
 * @example
 * usePopoverDismiss(open, wrapperRef, close);
 */
export function usePopoverDismiss(
  open: boolean,
  wrapper: RefObject<HTMLElement | null>,
  onDismiss: (returnFocus: boolean) => void,
): void {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onDismiss(true);
    }
    function onOutside(event: Event): void {
      const inside = event.target instanceof Node && wrapper.current?.contains(event.target);
      if (inside !== true) onDismiss(false);
    }
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
    };
  }, [open, wrapper, onDismiss]);
}
