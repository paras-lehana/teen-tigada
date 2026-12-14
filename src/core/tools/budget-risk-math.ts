/**
 * The statistics under the budget-risk simulation: a seeded generator, triangular draws and their
 * variance, a nearest-rank quantile and an equal-width histogram.
 *
 * Responsibility: small, exact helpers with no knowledge of budgets, so budget-risk.ts reads as
 * the plan's story and these read as textbook formulas. Boundary: pure; the seed is passed in,
 * so the same seed always gives the same stream (no Math.random in core).
 */

/** Three points of a triangular distribution, in whole rupees: least, most likely, most. */
export interface Triangle {
  readonly low: number;
  readonly likely: number;
  readonly high: number;
}

export interface HistogramBin {
  readonly from: number;
  readonly to: number;
  readonly count: number;
}

/** The histogram's number of equal-width bins, from the least to the largest total. */
export const HISTOGRAM_BINS = 12;
const UINT32 = 4_294_967_296;
/** A triangular distribution's variance is a sum of squares and products over 18. */
const TRIANGLE_VARIANCE_DIVISOR = 18;

/**
 * The mulberry32 generator: a tiny, fast 32-bit PRNG; the same seed gives the same stream.
 * @example
 * const next = mulberry32(2026); next(); // a number in [0, 1)
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32;
  };
}

/**
 * A triangular draw by the inverse CDF: `u` in [0, 1) maps to a value between low and high,
 * most often near likely.
 * @example
 * triangularSample(0.5, { low: 80, likely: 100, high: 120 }); // 100
 */
export function triangularSample(u: number, t: Triangle): number {
  const span = t.high - t.low;
  if (span <= 0) return t.likely;
  const cut = (t.likely - t.low) / span;
  return u < cut
    ? t.low + Math.sqrt(u * span * (t.likely - t.low))
    : t.high - Math.sqrt((1 - u) * span * (t.high - t.likely));
}

/**
 * The variance of a triangular distribution: (a² + b² + c² − ab − ac − bc) / 18.
 * @example
 * triangularVariance({ low: 0, likely: 0, high: 6 }); // 2
 */
export function triangularVariance(t: Triangle): number {
  const { low, likely, high } = t;
  const sumOfSquares = low ** 2 + likely ** 2 + high ** 2;
  return (sumOfSquares - low * likely - low * high - likely * high) / TRIANGLE_VARIANCE_DIVISOR;
}

/**
 * Nearest-rank quantile of ascending values (0 for none).
 * @example
 * quantile([1, 2, 3, 4], 0.5); // 2
 */
export function quantile(sorted: readonly number[], q: number): number {
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[rank] ?? 0;
}

/**
 * Twelve equal-width bins from the least to the largest of ascending values; bin edges are
 * rounded to whole rupees, and every value lands in exactly one bin (the largest in the last).
 * @example
 * histogramOf([10, 20, 30]).reduce((n, bin) => n + bin.count, 0); // 3
 */
export function histogramOf(sorted: readonly number[]): HistogramBin[] {
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const width = (max - min) / HISTOGRAM_BINS;
  const counts = new Array<number>(HISTOGRAM_BINS).fill(0);
  for (const value of sorted) {
    const index = width > 0 ? Math.min(HISTOGRAM_BINS - 1, Math.floor((value - min) / width)) : 0;
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts.map((count, index) => ({
    from: Math.round(min + index * width),
    to: Math.round(min + (index + 1) * width),
    count,
  }));
}
