/**
 * The six background palettes as the picker names them.
 *
 * Responsibility: one row per palette in lib/theme.ts's PALETTE_IDS (a missing one is a compile
 * error): the name and a few words on its colours; the light/dark modes' words too. Boundary:
 * words only; the colours live in styles/palettes.css and the swatches in theme-picker.css
 * (`.swatch--<palette>-1..3`).
 */
import type { Palette, ThemeMode } from '../lib/theme.js';

export interface PaletteInfo {
  readonly name: string;
  readonly description: string;
}

export const PALETTE_INFO: Readonly<Record<Palette, PaletteInfo>> = {
  marigold: { name: 'Marigold', description: 'Invitation-card paper, plum ink and marigold.' },
  peacock: { name: 'Peacock', description: 'Teal, peacock blue and gold.' },
  mehendi: { name: 'Mehendi', description: 'Henna green and saffron.' },
  rangoli: { name: 'Rangoli', description: 'Festive pink, magenta and saffron.' },
  midnight: { name: 'Midnight', description: 'Neon cyan and magenta on deep navy.' },
  paper: { name: 'Paper', description: 'Ink on newsprint, with a red pen.' },
};

export const MODE_LABELS: Readonly<Record<ThemeMode, string>> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
};

/** The three swatch dots per palette: page, action colour, garland colour. */
export const SWATCH_PARTS = [1, 2, 3] as const;
