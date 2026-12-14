/**
 * Every text and control colour pair in tokens.css meets WCAG contrast in both themes (text
 * 4.5:1; borders, the focus ring and the budget colours on a card 3:1), measured from the
 * stylesheet itself, so a token edit that breaks contrast (or the table in its header comment)
 * fails here. The same pairs are measured again for every background palette in palettes.css
 * (its overrides laid over tokens.css), light and dark.
 *
 * Needs the web project in vitest.config.ts to process these two stylesheets
 * (`css: { include: [/styles[\\/](tokens|palettes)\.css/] }`); otherwise Vitest blanks CSS imports.
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_CATEGORIES } from '../../core/schemas/index.js';
import { PALETTE_IDS, type Palette, type Theme } from '../lib/theme.js';
import palettesCss from '../styles/palettes.css?raw';
import tokensCss from '../styles/tokens.css?raw';

interface Pair {
  readonly fg: string;
  readonly bg: string;
  readonly min: number;
}

const TEXT_MIN = 4.5;
const NON_TEXT_MIN = 3;
const THEMES: readonly Theme[] = ['light', 'dark'];
const SURFACES = ['color-bg', 'color-bg-alt', 'color-surface'];
// From core, so a new category without its --budget-* token fails as a missing token.
const BUDGET = BUDGET_CATEGORIES.map((category) => category.replaceAll('_', '-'));
const TEXT = [
  'color-text',
  'color-text-muted',
  'color-link',
  'color-danger',
  'color-success',
  'color-ai',
];

const PAIRS: readonly Pair[] = [
  ...TEXT.flatMap((fg) => SURFACES.map((bg) => ({ fg, bg, min: TEXT_MIN }))),
  ...['color-border', 'color-focus'].flatMap((fg) =>
    SURFACES.map((bg) => ({ fg, bg, min: NON_TEXT_MIN })),
  ),
  { fg: 'color-on-accent', bg: 'color-accent', min: TEXT_MIN },
  { fg: 'color-on-accent', bg: 'color-accent-hover', min: TEXT_MIN },
  ...['color-danger', 'color-text', 'color-text-muted'].map((fg) => ({
    fg,
    bg: 'color-danger-soft',
    min: TEXT_MIN,
  })),
  ...['color-success', 'color-text'].map((fg) => ({ fg, bg: 'color-success-soft', min: TEXT_MIN })),
  ...['color-ai', 'color-text', 'color-text-muted'].map((fg) => ({
    fg,
    bg: 'color-ai-soft',
    min: TEXT_MIN,
  })),
  ...['marigold', 'marigold-deep'].map((bg) => ({ fg: 'color-on-marigold', bg, min: TEXT_MIN })),
  { fg: 'color-on-ink', bg: 'color-ink', min: TEXT_MIN },
  ...['marigold', 'marigold-deep'].map((bg) => ({ fg: 'color-ink', bg, min: NON_TEXT_MIN })),
  ...['marigold-soft', 'color-accent-soft'].flatMap((bg) =>
    ['color-text', 'color-text-muted'].map((fg) => ({ fg, bg, min: TEXT_MIN })),
  ),
  ...BUDGET.map((name) => ({ fg: `budget-${name}`, bg: 'color-surface', min: NON_TEXT_MIN })),
];

const ROOT_BLOCK = /:root \{([\s\S]*?)\n\}/;
const DECLARATION = /--([a-z0-9-]+):\s*([^;]+);/g;
const LIGHT_DARK = /^light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)$/i;
/** A colour that is the same in both themes, written as a plain hex value. */
const BOTH_THEMES = /^#[0-9a-f]{6}$/i;
const HEX_RADIX = 16;
const CHANNEL_MAX = 255;
/** WCAG 2.x relative luminance: the sRGB transfer function and the channel weights. */
const SRGB_KNEE = 0.04045;
const SRGB_SLOPE = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;
const LUMA = [0.2126, 0.7152, 0.0722] as const;
const FLARE = 0.05;
const CHANNEL_SHIFTS = [16, 8, 0] as const;

/** A palette's block in palettes.css; marigold has none (it is tokens.css as it is). */
function paletteBlock(palette: Palette): string | undefined {
  return new RegExp(`:root\\[data-palette='${palette}'\\] \\{([\\s\\S]*?)\\n\\}`).exec(
    palettesCss,
  )?.[1];
}

/** Every `light-dark()` or plain hex colour token in a block, as its value in one theme. */
function declarations(block: string, theme: Theme): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, name = '', raw = ''] of block.matchAll(DECLARATION)) {
    const trimmed = raw.trim();
    const pair = LIGHT_DARK.exec(trimmed);
    const value = theme === 'light' ? pair?.[1] : pair?.[2];
    if (value !== undefined) found.set(name, value);
    else if (BOTH_THEMES.test(trimmed)) found.set(name, trimmed);
  }
  return found;
}

/** The colour tokens one theme of one palette shows: tokens.css, then the palette's overrides. */
function tokens(theme: Theme, palette: Palette = 'marigold'): ReadonlyMap<string, string> {
  const block = ROOT_BLOCK.exec(tokensCss)?.[1];
  if (block === undefined) {
    throw new Error('tokens.css read as empty: add css.include for it to the web test project');
  }
  const base = declarations(block, theme);
  if (palette === 'marigold') return base;
  const overrides = paletteBlock(palette);
  if (overrides === undefined) {
    throw new Error(`palettes.css has no ${palette} block, or reads as empty (css.include)`);
  }
  return new Map([...base, ...declarations(overrides, theme)]);
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), HEX_RADIX);
  return CHANNEL_SHIFTS.reduce<number>((sum, shift, i) => {
    const c = ((n >> shift) & CHANNEL_MAX) / CHANNEL_MAX;
    const linear = c <= SRGB_KNEE ? c / SRGB_SLOPE : ((c + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA;
    return sum + (LUMA[i] ?? 0) * linear;
  }, 0);
}

function contrast(map: ReadonlyMap<string, string>, pair: Pair): number {
  const fg = map.get(pair.fg);
  const bg = map.get(pair.bg);
  if (fg === undefined || bg === undefined)
    throw new Error(`missing token in ${pair.fg}/${pair.bg}`);
  const [high = 0, low = 0] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (high + FLARE) / (low + FLARE);
}

const CASES = PALETTE_IDS.flatMap((palette) => THEMES.map((theme) => [palette, theme] as const));

describe('design token contrast', () => {
  it.each(CASES)(
    'meets 4.5:1 for text and 3:1 for borders, focus and budget colours (%s, %s)',
    (palette, theme) => {
      const map = tokens(theme, palette);
      const failing = PAIRS.filter((pair) => contrast(map, pair) < pair.min).map(
        (pair) => `${pair.fg} on ${pair.bg}: ${contrast(map, pair).toFixed(2)}:1`,
      );
      expect(failing).toEqual([]);
    },
  );

  it.each(PALETTE_IDS)('gives the page background its own dark value (%s)', (palette) => {
    expect(tokens('dark', palette).get('color-bg')).not.toBe(
      tokens('light', palette).get('color-bg'),
    );
  });

  it('lets a palette re-declare only tokens that tokens.css already has', () => {
    const known = new Set(
      [...tokensCss.matchAll(DECLARATION)].map(([, name = '']) => name).filter(Boolean),
    );
    const extra = PALETTE_IDS.flatMap((palette) => {
      const block = palette === 'marigold' ? '' : (paletteBlock(palette) ?? '');
      return [...block.matchAll(DECLARATION)]
        .map(([, name = '']) => name)
        .filter((name) => !known.has(name));
    });
    expect(extra).toEqual([]);
  });
});
