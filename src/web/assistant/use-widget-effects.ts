/**
 * The widget's page-wide effects: a bottom gutter for the launcher, and Escape from anywhere.
 *
 * Responsibility: while the widget is mounted, mark <html> with `has-assistant` (assistant.css
 * adds bottom scroll-padding and room under the footer, so the launcher never covers a focused
 * control, WCAG 2.4.11); while the panel is open, Escape closes it wherever focus is, unless
 * something above it (the theme picker) already handled that Escape. Boundary: effects only.
 */
import { useEffect } from 'react';

/** The class on <html> that makes room for the launcher (assistant.css). */
export const GUTTER_CLASS = 'has-assistant';

/**
 * Keeps the launcher's gutter on <html> while mounted.
 * @example
 * useLauncherGutter();
 */
export function useLauncherGutter(): void {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add(GUTTER_CLASS);
    return () => {
      root.classList.remove(GUTTER_CLASS);
    };
  }, []);
}

/**
 * Calls `onEscape` for an unhandled Escape anywhere on the page while `open`.
 * @example
 * useEscapeAnywhere(open, closeFromEscape);
 */
export function useEscapeAnywhere(open: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onEscape();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onEscape]);
}
