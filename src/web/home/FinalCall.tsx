/**
 * The closing band: the product's name in one Hindi line, and the same action as the hero.
 *
 * Responsibility: end the page on its one action. Trishund means "three trunks"; three heads
 * would mean three opinions, so "teen soond, teen soch" has its second "teen" struck out and
 * corrected to "ek": three agents, one mind, which is the product in one line. Boundary: the
 * Hindi carries lang="hi" and the English meaning follows it in words; the strike is drawn in
 * final-call.css and is still where motion is reduced.
 */
import type { ReactElement } from 'react';
import { PlanLink } from './PlanLink.js';

export function FinalCall(): ReactElement {
  return (
    <section className="final-call no-print" aria-labelledby="final-call-title">
      <p className="final-call__proverb" lang="hi">
        तीन सूंड, <del className="final-call__old">तीन</del> <ins className="final-call__new">एक</ins>{' '}
        सोच
      </p>
      <h2 id="final-call-title" className="final-call__title">
        Three trunks, one mind: the three agents argue, then agree on one plan.
      </h2>
      <p className="final-call__lead">
        Tell them your event once. Watch the plan get built, argued over and fixed, then take it to
        your calendar, your team’s WhatsApp or the printer.
      </p>
      <PlanLink tone="band" />
      <p className="final-call__promise">
        Free. No sign-up and no card. Nothing is booked or paid for you.
      </p>
    </section>
  );
}
