/**
 * A list of problems the Devil's Advocate found.
 *
 * Responsibility: each issue with its risk level, the part of the plan it is about, who found it
 * ("Checked by code" is a tested rule, "AI risk review" is the model's view), the message and the
 * advice. The level and the source are words, never colour alone. Boundary: display only; the
 * caller decides which issues to list and under which heading.
 */
import type { ReactElement } from 'react';
import type { ReviewIssue } from '../../core/schemas/index.js';
import { AREA_LABELS, SEVERITY_LABELS, SOURCE_LABELS } from './labels.js';

export interface IssueListProps {
  readonly issues: readonly ReviewIssue[];
}

export function IssueList({ issues }: IssueListProps): ReactElement {
  return (
    <ul className="issue-list plain-list" role="list">
      {issues.map((issue, index) => (
        <li key={`${issue.id}:${String(index)}`} className={`issue issue--${issue.severity}`}>
          <p className="issue__tags">
            <span className="tag">{SEVERITY_LABELS[issue.severity]}</span>
            <span className={`tag tag--${issue.source}`}>{SOURCE_LABELS[issue.source]}</span>
            <span className="tag">{AREA_LABELS[issue.area]}</span>
          </p>
          <p className="issue__message">{issue.message}</p>
          <p className="issue__fix">
            <strong>Fix:</strong> {issue.fix}
          </p>
        </li>
      ))}
    </ul>
  );
}
