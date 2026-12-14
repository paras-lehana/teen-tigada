/**
 * The header's theme picker: a "Theme" button that opens the palettes and the light/dark choice.
 *
 * Responsibility: a button with aria-expanded that opens a small non-modal dialog (ThemePanel);
 * Escape closes it and puts focus back on the button, and a click or focus outside closes it.
 * Every choice applies at once and is remembered. Boundary: the choices are use-theme-choice.ts's,
 * the closing rules use-popover-dismiss.ts's, the markup of the choices ThemePanel's.
 */
import { type ReactElement, useCallback, useId, useRef, useState } from 'react';
import { ThemePanel } from './ThemePanel.js';
import { usePopoverDismiss } from './use-popover-dismiss.js';
import { useThemeChoice } from './use-theme-choice.js';
import { tourTarget } from '../tour/tour-targets.js';

/** A painter's palette with three paint dots (24 x 24). */
const PALETTE_ICON =
  'M12 3a9 9 0 1 0 0 18c1.2 0 1.7-.8 1.7-1.6 0-.9-.6-1.3-.6-2.1 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4c0-4.9-4-8.8-9-8.8Z';

export function ThemePicker(): ReactElement {
  const choice = useThemeChoice();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);
  usePopoverDismiss(open, wrapperRef, close);

  return (
    <div className="theme-picker" ref={wrapperRef} {...tourTarget('theme')}>
      <button
        ref={buttonRef}
        type="button"
        className="theme-picker__button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen((was) => !was);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d={PALETTE_ICON} />
          <circle cx="7.5" cy="11" r="1.4" />
          <circle cx="10.5" cy="7" r="1.4" />
          <circle cx="15" cy="7.5" r="1.4" />
        </svg>
        <span className="theme-picker__word">Theme</span>
      </button>
      {open ? <ThemePanel id={panelId} choice={choice} /> : null}
    </div>
  );
}
