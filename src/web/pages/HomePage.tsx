/**
 * The home page: one job (plan an event with three agents that check each other) and one action.
 *
 * Responsibility: the order a first-time visitor needs. The hero states the job, proves it with
 * an example run and offers the action; "How it works" names the three agents; the planner does
 * the job; the rule list, "Try to break it" (the assistant's shield, tested live) and the
 * questions answer the doubts; the closing band repeats the action; a quiet link under the
 * hero's actions starts the demo tour. Arriving from another page with #plan (the About page's
 * closing link) jumps to the planner's first field, and with a plan menu's hash (#plan-budget,
 * #tool-drill) to that part of the plan. Boundary: composition only. The planner owns
 * its state, and the words live in home/home-content.ts.
 */
import { type ReactElement, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { BRAND_MARK } from '../../core/product.js';
import { Faq } from '../home/Faq.js';
import { FinalCall } from '../home/FinalCall.js';
import { HeroSlip } from '../home/HeroSlip.js';
import { HowItWorks } from '../home/HowItWorks.js';
import { HERO_PROOFS } from '../home/home-content.js';
import { PlanLink, jumpToPlanner } from '../home/PlanLink.js';
import { RuleChecks } from '../home/RuleChecks.js';
import { TryToBreakIt } from '../home/TryToBreakIt.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { PlannerJob } from '../planner/PlannerJob.js';
import { useTour } from '../tour/tour-context.js';
import { TOUR_LINK_WORDS } from '../tour/tour-steps.js';
import { tourTarget } from '../tour/tour-targets.js';
import { goToPlace } from '../workspace/go-to-place.js';

export function HomePage(): ReactElement {
  usePageTitle(
    'Plan your event',
    '/',
    'Plan a college fest, office party or family function with three AI agents that check each other: a schedule, a budget split in rupees and a checklist.',
  );
  const { hash, key } = useLocation();
  const { start } = useTour();
  useEffect(() => {
    if (hash === `#${ELEMENT_IDS.planner}`) {
      jumpToPlanner();
      return undefined;
    }
    return hash === '' ? undefined : goToPlace(hash.slice(1));
    // `key` changes on every visit, so choosing the same place again goes there again.
  }, [hash, key]);
  return (
    <div className="home">
      <section className="hero no-print" aria-labelledby="hero-title" {...tourTarget('hero')}>
        <div className="hero__copy">
          <p className="hero__eyebrow">
            <img className="hero__eyebrow-mark" src={BRAND_MARK} width="28" height="28" alt="" />
            Trishund · Three minds. One mission.
          </p>
          <h1 id="hero-title" className="hero__title">
            Plan your event with <span className="hero__mark">three AI agents</span> that check each
            other
          </h1>
          <p className="lead hero__lead">
            Tell them your event, guests and budget. The Mastermind splits the job, the Workhorse
            builds the plan, and the Devil’s Advocate sends it back until it holds up.
          </p>
          <div className="hero__actions">
            <PlanLink />
            <a className="button button--secondary" href={`#${ELEMENT_IDS.how}`}>
              Meet the three agents
            </a>
          </div>
          <p className="hero__tour">
            <button type="button" className="tour-link" onClick={start}>
              {TOUR_LINK_WORDS}
            </button>
          </p>
          <ul className="hero__proofs plain-list" aria-label="On every plan">
            {HERO_PROOFS.map((proof) => (
              <li key={proof} className="hero__proof">
                {proof}
              </li>
            ))}
          </ul>
        </div>
        <figure className="hero__figure">
          <HeroSlip />
          <figcaption className="hero__caption">
            An illustration of one run: the Devil’s Advocate sends back a college fest’s DJ night
            for playing past 10 PM in the open, and the Workhorse ends the music at 9:30 PM.
          </figcaption>
        </figure>
      </section>
      <HowItWorks />
      <PlannerJob />
      <RuleChecks />
      <TryToBreakIt />
      <Faq />
      <FinalCall />
    </div>
  );
}
