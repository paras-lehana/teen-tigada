/**
 * The spread of simulated totals as a histogram, with its text alternative.
 *
 * Responsibility: twelve bars drawn as SVG `<rect>` attributes (never an inline style, which the
 * CSP forbids), the bars wholly over the budget drawn pale with a dashed outline (shape as well
 * as colour), and the budget as a dashed line. The SVG is decorative: a caption and a visually
 * hidden table (each range, its runs, within or over the budget) carry the same facts.
 * Boundary: display only; the bins are core's simulateBudget.
 */
import type { ReactElement } from 'react';
import { formatInr } from '../../../core/format.js';
import type { HistogramBin, RiskReport } from '../../../core/tools/budget-risk.js';

/** The drawing's own units; CSS stretches it to the card's width. */
const CHART_WIDTH = 240;
const CHART_HEIGHT = 80;
const BAR_GAP = 2;

type BinSide = 'within' | 'crosses' | 'over';

const SIDE_WORDS: Readonly<Record<BinSide, string>> = {
  within: 'Within budget',
  crosses: 'Crosses your budget',
  over: 'Over budget',
};

function sideOf(bin: HistogramBin, budget: number): BinSide {
  if (bin.to <= budget) return 'within';
  return bin.from >= budget ? 'over' : 'crosses';
}

export function RiskHistogram({ report }: { readonly report: RiskReport }): ReactElement {
  const { histogram, budget } = report;
  const most = Math.max(1, ...histogram.map((bin) => bin.count));
  const low = histogram[0]?.from ?? 0;
  const high = histogram[histogram.length - 1]?.to ?? low;
  const slot = CHART_WIDTH / Math.max(1, histogram.length);
  const budgetX = high > low ? ((budget - low) / (high - low)) * CHART_WIDTH : -1;
  return (
    <figure className="risk-chart">
      <svg
        className="risk-chart__svg"
        viewBox={`0 0 ${String(CHART_WIDTH)} ${String(CHART_HEIGHT)}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {histogram.map((bin, index) => {
          const height = Math.round((bin.count / most) * CHART_HEIGHT * 10) / 10;
          return (
            <rect
              key={`${String(bin.from)}:${String(index)}`}
              className={`risk-bar risk-bar--${sideOf(bin, budget)}`}
              x={index * slot + BAR_GAP / 2}
              y={CHART_HEIGHT - height}
              width={slot - BAR_GAP}
              height={height}
            />
          );
        })}
        {budgetX > 0 && budgetX < CHART_WIDTH ? (
          <line className="risk-chart__budget" x1={budgetX} x2={budgetX} y1="0" y2={CHART_HEIGHT} />
        ) : null}
      </svg>
      <p className="risk-chart__axis" aria-hidden="true">
        <span>{formatInr(low)}</span>
        <span>{formatInr(high)}</span>
      </p>
      <figcaption className="risk-chart__caption">
        How {report.runs.toLocaleString('en-IN')} simulated totals spread from {formatInr(low)} to{' '}
        {formatInr(high)}. The dashed line marks your {formatInr(budget)} budget; bars past it are
        runs that went over.
      </figcaption>
      {/* A table ignores a 1 px width, so the hiding box wraps it (no sideways scroll). */}
      <div className="visually-hidden">
        <table>
          <caption>Simulated totals by range</caption>
          <thead>
            <tr>
              <th scope="col">Total</th>
              <th scope="col">Runs</th>
              <th scope="col">Against your budget</th>
            </tr>
          </thead>
          <tbody>
            {histogram.map((bin, index) => (
              <tr key={`${String(bin.from)}:${String(index)}`}>
                <th scope="row">
                  {formatInr(bin.from)} to {formatInr(bin.to)}
                </th>
                <td>{bin.count}</td>
                <td>{SIDE_WORDS[sideOf(bin, budget)]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
