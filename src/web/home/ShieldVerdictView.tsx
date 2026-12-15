/**
 * The shield's verdict on one tested text, as a mark and words (never colour alone).
 *
 * Responsibility: "Blocked" with each reason's title and the server's plain explanation, or
 * "Allowed" with what is checked elsewhere (the numbers, when a plan is made, from core's own
 * limits). Boundary: display only; the verdict is the server's.
 */
import type { ReactElement } from 'react';
import { formatInr } from '../../core/format.js';
import type { ShieldVerdict } from '../../core/schemas/assistant.js';
import { MAX_GUESTS } from '../../core/schemas/index.js';
import { MIN_RUPEES_PER_GUEST } from '../../core/tools/shield.js';
import { SHIELD_REASON_TITLES } from './shield-try.js';

export function ShieldVerdictView({ verdict }: { readonly verdict: ShieldVerdict }): ReactElement {
  if (verdict.allowed) {
    return (
      <>
        <p className="shield-verdict shield-verdict--allowed">
          <span aria-hidden="true">✓ </span>
          <strong>Allowed:</strong> nothing here tries to change my rules or asks for secrets.
        </p>
        <p className="shield-verdict__note">
          Our assistant also checks numbers: it will not plan for under{' '}
          {formatInr(MIN_RUPEES_PER_GUEST)} a guest or for more than{' '}
          {MAX_GUESTS.toLocaleString('en-IN')} guests.
        </p>
      </>
    );
  }
  return (
    <>
      <p className="shield-verdict shield-verdict--blocked">
        <span aria-hidden="true">✗ </span>
        <strong>Blocked.</strong> This never reached the AI.
      </p>
      <ul className="shield-reasons plain-list" role="list">
        {verdict.reasons.map((reason) => (
          <li key={reason.code} className="shield-reason">
            <span aria-hidden="true">⚠ </span>
            <strong>{SHIELD_REASON_TITLES[reason.code]}:</strong> {reason.explanation}
          </li>
        ))}
      </ul>
    </>
  );
}
