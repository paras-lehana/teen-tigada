/**
 * Budget risk: how likely the real bill stays inside the budget.
 *
 * Responsibility: run core's seeded simulation on this device over the plan's cost assumptions
 * (or the likely costs the reader typed), and show the verdict, the share of runs within budget,
 * the likely (median) and bad-day (90th percentile) totals, where the plan stands (words and an
 * icon), the histogram, the lines that move the total most and the assumption ledger. The same
 * figures always give the same answer (fixed seed). Boundary: composition and state; the maths
 * is core's budget-risk.ts.
 */
import { type ReactElement, useMemo, useState } from 'react';
import { formatInr, formatPercent } from '../../../core/format.js';
import { defaultAssumptions, simulateBudget } from '../../../core/tools/budget-risk.js';
import { BUDGET_LINE_NAMES } from '../../planner/labels.js';
import { ToolIcon } from '../ToolIcon.js';
import type { ToolTabProps } from '../types.js';
import { AssumptionLedger } from './AssumptionLedger.js';
import { LIKELY_COST_ERROR, likelyDraft, riskStanding, withLikely } from './risk-model.js';
import { RiskHistogram } from './RiskHistogram.js';

export function BudgetRiskTab({ result }: ToolTabProps): ReactElement {
  const { event, plan } = result;
  const base = useMemo(() => defaultAssumptions(event, plan), [event, plan]);
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const assumptions = useMemo(
    () =>
      base.map((assumption) => {
        const typed = drafts[assumption.id];
        return withLikely(assumption, typed === undefined ? undefined : likelyDraft(typed));
      }),
    [base, drafts],
  );
  const errors = Object.fromEntries(
    Object.entries(drafts).flatMap(([id, typed]) =>
      likelyDraft(typed) === undefined ? [[id, LIKELY_COST_ERROR]] : [],
    ),
  );
  const report = useMemo(() => simulateBudget(event.budget, assumptions), [event, assumptions]);
  const standing = riskStanding(report);

  return (
    <div className="risk stack">
      <p className="tool-lead">
        This runs your costs {report.runs.toLocaleString('en-IN')} times, each landing somewhere
        between its low and high, to see how often the whole bill fits your budget.
      </p>
      <p className="risk__verdict">{report.verdict}</p>
      <dl className="risk__stats">
        <div>
          <dt>Runs within budget</dt>
          <dd>{formatPercent(report.withinBudget)}</dd>
        </div>
        <div>
          <dt>Likely total (median)</dt>
          <dd>{formatInr(report.p50)}</dd>
        </div>
        <div>
          <dt>Bad day (9 in 10 runs cost less)</dt>
          <dd>{formatInr(report.p90)}</dd>
        </div>
        <div>
          <dt>Your budget</dt>
          <dd>{formatInr(report.budget)}</dd>
        </div>
      </dl>
      <p className={`tool-status tool-status--${standing.tone}`}>
        <ToolIcon name={standing.tone === 'ok' ? 'check' : 'alert'} />
        {standing.words}
      </p>
      <RiskHistogram report={report} />
      <h3>What moves the total most</h3>
      <ol className="tool-lines">
        {report.drivers.map((driver) => (
          <li key={driver.category}>
            {BUDGET_LINE_NAMES[driver.category]}: {formatPercent(driver.share)} of the spread
          </li>
        ))}
      </ol>
      <h3>Assumption ledger</h3>
      <p className="tool-lead">
        Each cost below, how sure we are of it, and why. Change a likely cost to see the odds move.
        Contingency is the buffer that absorbs overruns, so it is not drawn as a cost.
      </p>
      <AssumptionLedger
        assumptions={assumptions}
        drafts={drafts}
        errors={errors}
        onDraft={(id, typed) => setDrafts((now) => ({ ...now, [id]: typed }))}
        onReset={() => setDrafts({})}
      />
    </div>
  );
}
