/**
 * One rehearsed disruption: what it knocks over, the recovery, and what to send.
 *
 * Responsibility: how the Plan B was made (written for the words by a named model, with its
 * provenance, or the closest standard one and why; or that one is being written), code's lines
 * for what the reader told us, the Devil's Advocate's knock-on effects, the Workhorse's three
 * numbered steps, the schedule before and after (changed blocks marked), the money moved in
 * rupees, each coordinator message with Copy and "Send on WhatsApp", and what the rules still
 * find after the recovery. Boundary: display only; the drill is core's.
 */
import type { ReactElement } from 'react';
import { madeByLine } from '../../../core/assistant/cards-drill.js';
import type { DrillResult } from '../../../core/tools/drills/drills.js';
import { ProvenanceBadge } from '../../components/ProvenanceBadge.js';
import { AGENTS } from '../../planner/labels.js';
import { IssueList } from '../../planner/IssueList.js';
import { ShareActions } from '../ShareActions.js';
import { ToolIcon } from '../ToolIcon.js';
import { MoneyMoves } from './MoneyMoves.js';
import { ScheduleDiff } from './ScheduleDiff.js';
import { WRITING_NOTICE } from './use-plan-b.js';

export interface DrillReportProps {
  readonly drill: DrillResult;
  /** True while a Plan B for the exact words is being written; the closest one shows meanwhile. */
  readonly writing?: boolean;
  readonly onNotice: (message: string) => void;
}

/** How the Plan B was made: a model's badge and note, the closest one's note, or nothing. */
function MadeBy({
  drill,
  writing,
}: {
  readonly drill: DrillResult;
  readonly writing: boolean;
}): ReactElement | null {
  const { made } = drill;
  if (writing) {
    return <p className="tool-status tool-status--warn">{WRITING_NOTICE}</p>;
  }
  const note = madeByLine(drill);
  if (made.kind === 'custom') {
    return (
      <div>
        <ProvenanceBadge
          provenance={{
            source: 'gemini',
            model: made.model,
            ...(made.latencyMs === undefined ? {} : { latencyMs: made.latencyMs }),
          }}
          verb="Written"
        />
        <p>{note}</p>
      </div>
    );
  }
  return note === undefined ? null : <p className="tool-status tool-status--warn">{note}</p>;
}

export function DrillReport({ drill, writing = false, onNotice }: DrillReportProps): ReactElement {
  const clear = drill.issues.length === 0;
  return (
    <div className="drill-report stack">
      <h3>{drill.title}</h3>
      <MadeBy drill={drill} writing={writing} />
      {drill.extras.length === 0 ? null : (
        <>
          <h4>For what you told us</h4>
          <ul className="tool-lines">
            {drill.extras.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
      <div className="tool-voice tool-voice--advocate">
        <h4>{AGENTS.advocate.name}: what this knocks over</h4>
        <ul className="tool-lines">
          {drill.cascade.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
      <div className="tool-voice tool-voice--workhorse">
        <h4>{AGENTS.workhorse.name}: recover in three steps</h4>
        <ol className="drill-steps">
          {drill.recovery.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
      <h4>Schedule before and after</h4>
      <ScheduleDiff before={drill.before} after={drill.after} />
      <h4>Money moves</h4>
      {drill.budgetMoves.length === 0 ? (
        <p>No money needs to move.</p>
      ) : (
        <MoneyMoves moves={drill.budgetMoves} />
      )}
      <h4>Messages to send</h4>
      <ul className="tool-cards plain-list" role="list">
        {drill.messages.map((message, index) => (
          <li key={`${message.to}:${String(index)}`} className="tool-card">
            <p className="tool-card__title">To {message.to}</p>
            <p className="tool-pre">{message.text}</p>
            <ShareActions
              text={message.text}
              what={`the message for ${message.to}`}
              onNotice={onNotice}
              whatsapp
            />
          </li>
        ))}
      </ul>
      <p className={`tool-status tool-status--${clear ? 'ok' : 'warn'}`}>
        <ToolIcon name={clear ? 'check' : 'alert'} />
        {clear
          ? 'After this recovery the rules find nothing open.'
          : 'After this recovery the rules still flag these:'}
      </p>
      {clear ? null : <IssueList issues={drill.issues} />}
    </div>
  );
}
