/**
 * The verify page of a plan passport, reached only through a passport's link or QR code.
 *
 * Responsibility: read the passport from the address's fragment (plain or packed), work its id
 * out again, re-run every rule check in the reader's own browser as of India's today, and show the
 * id, the event, the checks, the schedule and the budget, saying that nothing was sent anywhere.
 * A missing or damaged passport gets a friendly explanation and a way home. Boundary: the fragment
 * never reaches the server; reading, the id and the checks are core's, through
 * toolkit/b/passport-link.ts.
 */
import { type ReactElement, useId, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { type PassportData, passportChecks } from '../../core/tools/passport.js';
import { Button } from '../components/Button.js';
import { LoadingState } from '../components/LoadingState.js';
import { formatDay } from '../lib/day-format.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { indiaToday } from '../lib/india-time.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { PassportChecks, PassportFacts } from '../toolkit/b/PassportParts.js';
import { PassportPlan } from '../toolkit/b/PassportPlan.js';
import { useOpenedPassport, usePlanId } from '../toolkit/b/passport-link.js';

function BadPassport({ message }: { readonly message: string }): ReactElement {
  return (
    <div className="stack reading">
      <h1>This passport could not be read</h1>
      <p>{message}</p>
      <p>
        The link may have been cut short when it was copied. Ask the person who sent it for the full
        link or the QR code again, or plan an event of your own.
      </p>
      <p>
        <Link className="button button--primary" to="/">
          Go to the home page
        </Link>
      </p>
    </div>
  );
}

function OpenedPassport({ data }: { readonly data: PassportData }): ReactElement {
  const checksId = useId();
  const id = usePlanId(data);
  const [today] = useState(indiaToday);
  const checks = useMemo(() => passportChecks(data, today), [data, today]);
  return (
    <div className="passport-page stack">
      <h1>Plan passport</h1>
      <p className="passport-id">
        Fingerprint <strong className="passport-id__value">{id ?? 'working it out…'}</strong>
      </p>
      <p>
        This ID was worked out again here, from the plan itself. If anything in the plan had been
        changed, it would not match the ID you were given.
      </p>
      <PassportFacts data={data} />
      <section className="passport-page__checks" aria-labelledby={checksId}>
        <h2 id={checksId}>Every check, run again today</h2>
        <PassportChecks checks={checks} />
        <p className="passport-page__stamp">
          Re-checked in your browser on {formatDay(today)}; nothing was sent anywhere.
        </p>
      </section>
      <PassportPlan data={data} />
      <div className="button-row no-print">
        <Link className="button button--primary" to={`/#${ELEMENT_IDS.planner}`}>
          Plan your own event
        </Link>
        <Button
          onClick={() => {
            window.print();
          }}
        >
          Print
        </Button>
      </div>
    </div>
  );
}

export function PassportPage(): ReactElement {
  usePageTitle('Plan passport', '/passport');
  const { hash } = useLocation();
  const opened = useOpenedPassport(hash);
  if (opened === undefined) {
    return (
      <div className="stack reading">
        <h1>Plan passport</h1>
        <LoadingState label="Reading the passport…" />
      </div>
    );
  }
  return opened.ok ? (
    <OpenedPassport data={opened.value} />
  ) : (
    <BadPassport message={opened.error.message} />
  );
}
