/**
 * The black box replay: the trio's run as a timeline the reader steps through.
 *
 * Responsibility: a numbered list of every turn (the current one marked as the step), the current
 * step's agent, summary, lines, problems and provenance, and Previous / Next with "Step 2 of 5";
 * the step that opens is announced through the planner's live region. Nothing moves on its own
 * (no auto-play), so reduced motion needs nothing more. Boundary: display only; the steps are
 * replay-steps.ts's, the problems IssueList's.
 */
import { type ReactElement, useId, useState } from 'react';
import { ProvenanceBadge } from '../../components/ProvenanceBadge.js';
import { IssueList } from '../../planner/IssueList.js';
import { AGENTS } from '../../planner/labels.js';
import type { Turn } from '../../planner/turns.js';
import { type ReplayStep, replaySteps } from './replay-steps.js';

function StepView({ step }: { readonly step: ReplayStep }): ReactElement {
  return (
    <div className={`replay__panel replay__panel--${step.agent}`}>
      <p className="replay__title">
        <strong>{step.title}</strong>: {step.summary}
      </p>
      <ProvenanceBadge provenance={step.provenance} verb={AGENTS[step.agent].verb} />
      <ul className="replay__lines">
        {step.lines.map((line, index) => (
          <li key={`${line}:${String(index)}`}>{line}</li>
        ))}
      </ul>
      {step.issues.length === 0 ? null : (
        <>
          <p className="replay__issues-title">{step.issuesTitle}:</p>
          <IssueList issues={step.issues} />
        </>
      )}
    </div>
  );
}

export interface BlackBoxReplayProps {
  readonly turns: readonly Turn[];
  readonly onNotice: (message: string) => void;
}

export function BlackBoxReplay({ turns, onNotice }: BlackBoxReplayProps): ReactElement {
  const headingId = useId();
  const steps = replaySteps(turns);
  const [at, setAt] = useState(0);
  const current = steps[Math.min(at, steps.length - 1)];

  function go(index: number): void {
    const step = steps[index];
    if (step === undefined || index === at) return;
    setAt(index);
    onNotice(
      `Step ${String(index + 1)} of ${String(steps.length)}. ${step.title}: ${step.summary}`,
    );
  }

  return (
    <section className="replay" aria-labelledby={headingId}>
      <h4 id={headingId}>Black box replay</h4>
      {current === undefined ? (
        <p>There are no turns to replay for this plan.</p>
      ) : (
        <>
          <p>Step through what the three agents did, one turn at a time.</p>
          <ol className="replay__list">
            {steps.map((step, index) => (
              <li key={step.id}>
                <button
                  type="button"
                  className="tool-chip replay__step"
                  aria-current={index === at ? 'step' : undefined}
                  onClick={() => {
                    go(index);
                  }}
                >
                  {step.title}
                </button>
              </li>
            ))}
          </ol>
          <p className="replay__count">
            Step {at + 1} of {steps.length}
          </p>
          <StepView step={current} />
          <div className="button-row">
            <button
              type="button"
              className="button button--secondary"
              aria-disabled={at === 0 ? true : undefined}
              onClick={() => {
                go(at - 1);
              }}
            >
              Previous step
            </button>
            <button
              type="button"
              className="button button--secondary"
              aria-disabled={at === steps.length - 1 ? true : undefined}
              onClick={() => {
                go(at + 1);
              }}
            >
              Next step
            </button>
          </div>
        </>
      )}
    </section>
  );
}
