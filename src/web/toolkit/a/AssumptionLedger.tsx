/**
 * The assumption ledger: every cost the simulation draws, how sure it is, and why.
 *
 * Responsibility: one card per budget line with its tag (grounded, estimated or a rough guess,
 * in words with an icon), its low and high in rupees, the reason, and a labelled field for the
 * likely cost the reader may change; a button puts the plan's own figures back. Boundary:
 * display and input only; BudgetRiskTab.tsx owns the typed values and reruns the simulation.
 */
import { type ReactElement, useId } from 'react';
import { formatInr } from '../../../core/format.js';
import type { Assumption, AssumptionTag } from '../../../core/tools/budget-risk.js';
import { Button } from '../../components/Button.js';
import { Field } from '../../components/Field.js';
import { ToolIcon, type ToolIconName } from '../ToolIcon.js';
import { TAG_WORDS } from './risk-model.js';

const TAG_ICONS: Readonly<Record<AssumptionTag, ToolIconName>> = {
  grounded: 'check',
  estimated: 'info',
  guess: 'alert',
};

export interface AssumptionLedgerProps {
  readonly assumptions: readonly Assumption[];
  /** What the reader typed per assumption id; absent ids show the plan's figure. */
  readonly drafts: Readonly<Record<string, string>>;
  /** The error per assumption id whose typed figure is not a whole amount. */
  readonly errors: Readonly<Record<string, string>>;
  readonly onDraft: (id: string, typed: string) => void;
  readonly onReset: () => void;
}

export function AssumptionLedger({
  assumptions,
  drafts,
  errors,
  onDraft,
  onReset,
}: AssumptionLedgerProps): ReactElement {
  const baseId = useId();
  return (
    <div className="ledger stack">
      <ul className="tool-cards plain-list" role="list">
        {assumptions.map((assumption) => (
          <li key={assumption.id} className="tool-card ledger__row">
            <p className="tool-card__title">
              {assumption.label}{' '}
              <span className={`tag ledger__tag ledger__tag--${assumption.tag}`}>
                <ToolIcon name={TAG_ICONS[assumption.tag]} />
                {TAG_WORDS[assumption.tag]}
              </span>
            </p>
            <p className="ledger__range">
              Low {formatInr(assumption.low)} · high {formatInr(assumption.high)}
            </p>
            <Field
              id={`${baseId}-${assumption.id}`}
              label={`Likely cost of ${assumption.label.toLowerCase()} (₹)`}
              error={errors[assumption.id]}
            >
              {(control) => (
                <input
                  {...control}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={drafts[assumption.id] ?? String(assumption.likely)}
                  onChange={(event) => onDraft(assumption.id, event.target.value)}
                />
              )}
            </Field>
            <p className="ledger__why">{assumption.why}</p>
          </li>
        ))}
      </ul>
      <Button onClick={onReset}>Use the plan’s figures again</Button>
    </div>
  );
}
