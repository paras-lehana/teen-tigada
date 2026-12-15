/**
 * The plan menu: a sidebar beside the plan on a wide screen, a "Go to" drop-down on a phone.
 *
 * Responsibility: one navigation landmark with every place in groups and the current one marked
 * (aria-current and a bar, not colour alone). On a phone the list folds behind a sticky button
 * that names where the reader is (aria-expanded; Escape or a press outside closes it and focus
 * goes back to the button); workspace.css decides which of the two shapes shows. Boundary: links
 * only; the home page carries out their hashes (go-to-place.ts).
 */
import { type ReactElement, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { tourTarget } from '../tour/tour-targets.js';
import { LIVE_PLACE, PLACE_GROUPS, labelOfPlace } from './places.js';
import { useCurrentPlace } from './use-current-place.js';

export interface WorkspaceNavProps {
  /** The page the menu is on: the plan (home) or the live dashboard. */
  readonly page: 'plan' | 'live';
}

/** While `open`: a press outside `inside` or Escape calls `close` (Escape says it was the key). */
function useDismiss(
  open: boolean,
  inside: { readonly current: HTMLElement | null },
  close: (byKey: boolean) => void,
): void {
  useEffect(() => {
    if (!open) return undefined;
    const onPress = (event: PointerEvent): void => {
      if (event.target instanceof Node && inside.current?.contains(event.target) === false) {
        close(false);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close(true);
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, inside, close]);
}

export function WorkspaceNav({ page }: WorkspaceNavProps): ReactElement {
  const baseId = useId();
  const nav = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback((byKey: boolean) => {
    setOpen(false);
    if (byKey) toggle.current?.focus();
  }, []);
  const inPlan = useCurrentPlace();
  const here = page === 'live' ? LIVE_PLACE : inPlan;
  useDismiss(open, nav, close);

  return (
    <nav
      ref={nav}
      className="workspace-nav no-print"
      aria-label="Plan menu"
      {...tourTarget('menu')}
    >
      <button
        ref={toggle}
        type="button"
        className="workspace-nav__toggle"
        aria-expanded={open}
        aria-controls={`${baseId}-list`}
        onClick={() => setOpen(!open)}
      >
        <span>
          Go to: <strong>{labelOfPlace(here) ?? 'any part of your plan'}</strong>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div
        id={`${baseId}-list`}
        className={open ? 'workspace-nav__list is-open' : 'workspace-nav__list'}
      >
        {PLACE_GROUPS.map((group, index) => (
          <div key={group.title} className="workspace-nav__group">
            <p id={`${baseId}-${String(index)}`} className="workspace-nav__title">
              {group.title}
            </p>
            <ul className="plain-list" role="list" aria-labelledby={`${baseId}-${String(index)}`}>
              {group.places.map((place) => (
                <li key={place.id}>
                  <Link
                    to={place.to}
                    className="workspace-nav__link"
                    aria-current={
                      place.id === here ? (page === 'live' ? 'page' : 'location') : undefined
                    }
                    onClick={() => setOpen(false)}
                  >
                    {place.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
