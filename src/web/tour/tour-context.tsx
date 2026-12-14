/**
 * The demo tour's state, shared by the header button, the hero link and the tour layer.
 *
 * Responsibility: which step is showing (or none), and start, next, back and end. Starting from
 * another page goes home first; a shared address with `?tour` (for example
 * https://teen-tigada.lehana.in/?tour) starts the tour on arrival and then drops the flag; ending
 * puts focus back where the tour was started. Boundary: state only; TourLayer.tsx draws the
 * steps and carries out their actions.
 */
import {
  type ReactElement,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TOUR_STEPS } from './tour-steps.js';

/** The address flag that starts the tour: /?tour */
export const TOUR_PARAM = 'tour';
const LAST_STEP = TOUR_STEPS.length - 1;

export interface TourControls {
  /** The step showing, or null when the tour is not running. */
  readonly index: number | null;
  readonly start: () => void;
  readonly next: () => void;
  readonly back: () => void;
  readonly end: () => void;
}

const TourContext = createContext<TourControls | null>(null);

function asksForTour(search: string): boolean {
  return new URLSearchParams(search).has(TOUR_PARAM);
}

export interface TourProviderProps {
  readonly children: ReactNode;
}

export function TourProvider({ children }: TourProviderProps): ReactElement {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [index, setIndex] = useState<number | null>(() => (asksForTour(search) ? 0 : null));
  const opener = useRef<HTMLElement | null>(null);

  // The flag has done its job once the tour is open; a reload should not start it again.
  useEffect(() => {
    if (asksForTour(search)) void navigate(pathname, { replace: true });
  }, [search, pathname, navigate]);

  const start = useCallback(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (pathname !== '/') void navigate('/');
    setIndex(0);
  }, [pathname, navigate]);

  const end = useCallback(() => {
    setIndex(null);
    opener.current?.focus();
    opener.current = null;
  }, []);

  const next = useCallback(() => {
    setIndex((at) => (at === null ? null : Math.min(at + 1, LAST_STEP)));
  }, []);

  const back = useCallback(() => {
    setIndex((at) => (at === null ? null : Math.max(at - 1, 0)));
  }, []);

  const controls = useMemo(
    () => ({ index, start, next, back, end }),
    [index, start, next, back, end],
  );
  return <TourContext.Provider value={controls}>{children}</TourContext.Provider>;
}

/**
 * The tour's state and controls; only inside TourProvider (Layout.tsx).
 * @example
 * const { start } = useTour();
 */
export function useTour(): TourControls {
  const controls = useContext(TourContext);
  if (controls === null) throw new Error('useTour needs a TourProvider above it.');
  return controls;
}
