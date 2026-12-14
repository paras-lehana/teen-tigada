/**
 * Solo against Trio, side by side: the same rule checks applied to both plans.
 *
 * Responsibility: one table (the check, the trio's figure, Solo's figure) with the score out of
 * 100, rupees over budget, clashing blocks, outdoor blocks after 10 PM, tasks already late,
 * missing essentials and the problems by risk level; then each side's problem list behind a
 * disclosure. Solo's column says "Not run yet" until a real Solo plan was scored.
 * Boundary: display only; every number is core's scorePlan (tools/arena.ts).
 */
import type { ReactElement } from 'react';
import { countOf, formatInr } from '../../../core/format.js';
import { ARENA_FULL_SCORE, type ArenaScore } from '../../../core/tools/arena.js';
import { IssueList } from '../../planner/IssueList.js';

interface ArenaRow {
  readonly check: string;
  readonly value: (score: ArenaScore) => string;
}

const ARENA_ROWS: readonly ArenaRow[] = [
  { check: 'Score', value: (score) => `${String(score.score)} / ${String(ARENA_FULL_SCORE)}` },
  {
    check: 'Over budget',
    value: (score) => (score.overspend > 0 ? formatInr(score.overspend) : 'No'),
  },
  { check: 'Clashing blocks', value: (score) => String(score.overlaps) },
  { check: 'Outdoor blocks after 10 PM', value: (score) => String(score.afterQuiet) },
  { check: 'Tasks already late', value: (score) => String(score.lateTasks) },
  { check: 'Missing essentials', value: (score) => String(score.missingEssentials) },
  {
    check: 'Problems by risk',
    value: (score) =>
      `${String(score.high)} high, ${String(score.medium)} medium, ${String(score.low)} low`,
  },
];

function Problems({
  who,
  score,
}: {
  readonly who: string;
  readonly score: ArenaScore;
}): ReactElement {
  return (
    <details className="why">
      <summary>
        {who}: {countOf(score.issues.length, 'problem')}
      </summary>
      {score.issues.length === 0 ? <p>Every rule passes.</p> : <IssueList issues={score.issues} />}
    </details>
  );
}

export interface ArenaCompareProps {
  readonly trio: ArenaScore;
  /** Solo's score, once a real Solo plan came back and was scored. */
  readonly solo: ArenaScore | undefined;
}

export function ArenaCompare({ trio, solo }: ArenaCompareProps): ReactElement {
  return (
    <div className="arena stack">
      <table className="arena__table">
        <caption>The same checks on both plans</caption>
        <thead>
          <tr>
            <th scope="col">Check</th>
            <th scope="col">Trio</th>
            <th scope="col">Solo</th>
          </tr>
        </thead>
        <tbody>
          {ARENA_ROWS.map((row) => (
            <tr key={row.check}>
              <th scope="row">{row.check}</th>
              <td>{row.value(trio)}</td>
              <td>{solo === undefined ? 'Not run yet' : row.value(solo)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Problems who="Trio’s plan" score={trio} />
      {solo === undefined ? null : <Problems who="Solo’s plan" score={solo} />}
    </div>
  );
}
