/**
 * The Plan passport tab: the finished plan as one link anyone can re-check, with an id.
 *
 * Responsibility: build the passport from the run (passport-link.ts), show its id, the fresh rule
 * checks, a QR code of the packed verify link, and Copy link, Open the verify page and Print (the
 * passport alone on paper). Boundary: composition; the data, links and id are passport-link.ts's,
 * the checks core's; nothing is stored on a server, the plan travels inside the link.
 */
import { type ReactElement, useMemo } from 'react';
import { countOf } from '../../../core/format.js';
import { passportChecks } from '../../../core/tools/passport.js';
import { Button } from '../../components/Button.js';
import type { ToolTabProps } from '../types.js';
import { CopyButton, NewTabLink } from './KitActions.js';
import { PassportChecks, PassportFacts } from './PassportParts.js';
import { PrintSheet, usePrintSheet } from './PrintSheet.js';
import { PassportQr } from './QrCode.js';
import { passportFromRun, usePackedQr, usePlanId, verifyLink } from './passport-link.js';

export function PassportTab({ result, turns, onNotice }: ToolTabProps): ReactElement {
  const data = useMemo(() => passportFromRun(result, turns), [result, turns]);
  const checks = useMemo(() => passportChecks(data, result.today), [data, result.today]);
  const id = usePlanId(data);
  const packed = usePackedQr(data);
  const link = verifyLink(window.location.origin, data);
  const { printing, print } = usePrintSheet();
  const passed = checks.filter((check) => check.passed).length;
  const idWords = id ?? 'working it out…';

  return (
    <div className="passport-tab stack">
      <p>
        The passport packs this plan into one link. Whoever opens it sees the plan and re-runs every
        check in their own browser; nothing is stored on a server.
      </p>
      <p className="passport-id">
        Fingerprint <strong className="passport-id__value">{idWords}</strong>
      </p>
      <p>
        {passed} of {countOf(checks.length, 'check')} pass today:
      </p>
      <PassportChecks checks={checks} />
      <PassportQr packed={packed} fullLength={link.length} />
      <div className="button-row">
        <CopyButton
          text={link}
          label="Copy link"
          copied="Passport link copied."
          onNotice={onNotice}
          primary
        />
        <NewTabLink href={link}>Open the verify page</NewTabLink>
        <Button onClick={print}>Print passport</Button>
      </div>
      <PrintSheet printing={printing}>
        <article className="passport-print" aria-label="Plan passport">
          <p className="passport-print__title">Plan passport</p>
          <p className="passport-id">
            Fingerprint <strong className="passport-id__value">{idWords}</strong>
          </p>
          <PassportFacts data={data} />
          <PassportChecks checks={checks} />
          <PassportQr packed={packed} fullLength={link.length} />
        </article>
      </PrintSheet>
    </div>
  );
}
