/**
 * Every text and control colour pair in tokens.css meets WCAG contrast in both themes (text
 * 4.5:1; borders, the focus ring and the budget colours on a card 3:1), measured from the
 * stylesheet itself, so a token edit that breaks contrast (or the table in its header comment)
 * fails here.
 *
 * Needs the web project in vitest.config.ts to process this one stylesheet
 * (`css: { include: [/styles[\\/]tokens\.css/] }`); otherwise Vitest blanks CSS imports.
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_CATEGORIES } from '../../core/schemas/index.js';
import tokensCss from '../styles/tokens.css?raw';

type Theme = 'light' | 'dark';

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

/** Every `light-dark()` or plain hex colour token, as its value in one theme. */
function tokens(theme: Theme): ReadonlyMap<string, string> {
  const block = ROOT_BLOCK.exec(tokensCss)?.[1];
  if (block === undefined) {
    throw new Error('tokens.css read as empty: add css.include for it to the web test project');
  }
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

describe('design token contrast', () => {
  it.each(THEMES)(
    'meets 4.5:1 for text and 3:1 for borders, focus and budget colours (%s)',
    (theme) => {
      const map = tokens(theme);
      const failing = PAIRS.filter((pair) => contrast(map, pair) < pair.min).map(
        (pair) => `${pair.fg} on ${pair.bg}: ${contrast(map, pair).toFixed(2)}:1`,
      );
      expect(failing).toEqual([]);
    },
  );

  it('gives the page background its own dark value', () => {
    expect(tokens('dark').get('color-bg')).not.toBe(tokens('light').get('color-bg'));
  });
});
