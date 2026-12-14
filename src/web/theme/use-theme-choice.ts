/**
 * The reader's palette and light/dark choice as React state.
 *
 * Responsibility: start from what is stored (lib/theme.ts), apply and remember each new choice,
 * and put the palette on <html> once on mount, so a page whose start-up did not apply it yet
 * still shows it. Boundary: state only; storage and the <html> attributes are lib/theme.ts's.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  type Palette,
  type ThemeMode,
  applyPalette,
  choosePalette,
  chooseThemeMode,
  initialPalette,
  readThemeMode,
} from '../lib/theme.js';

export interface ThemeChoice {
  readonly palette: Palette;
  readonly mode: ThemeMode;
  readonly setPalette: (palette: Palette) => void;
  readonly setMode: (mode: ThemeMode) => void;
}

/**
 * The current choices and their setters.
 * @example
 * const { palette, setPalette } = useThemeChoice();
 */
export function useThemeChoice(): ThemeChoice {
  const [palette, setPaletteState] = useState<Palette>(initialPalette);
  const [mode, setModeState] = useState<ThemeMode>(readThemeMode);

  useEffect(() => {
    applyPalette(initialPalette());
  }, []);

  const setPalette = useCallback((next: Palette) => {
    choosePalette(next);
    setPaletteState(next);
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    chooseThemeMode(next);
    setModeState(next);
  }, []);

  return { palette, mode, setPalette, setMode };
}
