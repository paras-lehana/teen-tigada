/**
 * "How it works": the three agents as three numbered steps, beside the logo whose three trunks
 * they are.
 *
 * Responsibility: say who does what, in the order they speak, with each agent's portrait and
 * colour from the team room, so the reader meets the same three faces when the planner runs, and
 * say which trunk of Trishund each one is. Boundary: words come from home-content.ts; the picture
 * is decoration (TrunkArt, aria-hidden).
 */
import type { ReactElement } from 'react';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { AgentAvatar } from '../planner/team/AgentAvatar.js';
import { STEPS, TRUNKS_LINE } from './home-content.js';
import { TrunkArt } from './TrunkArt.js';
import { tourTarget } from '../tour/tour-targets.js';

export function HowItWorks(): ReactElement {
  return (
    <section
      className="home-section how no-print"
      aria-labelledby="how-title"
      id={ELEMENT_IDS.how}
      {...tourTarget('how')}
    >
      <div className="how__art">
        <TrunkArt />
      </div>
      <div className="how__copy">
        <p className="kicker">How it works</p>
        <h2 id="how-title">One plans, one builds, one argues</h2>
        <p className="how__trunks">{TRUNKS_LINE}</p>
        <ol className="how__steps plain-list">
          {STEPS.map((step, index) => (
            <li key={step.agent} className={`how-step how-step--${step.agent}`}>
              <span className="how-step__portrait">
                <AgentAvatar agent={step.agent} />
              </span>
              <div>
                <h3 className="how-step__title">
                  <span className="how-step__number">{index + 1}</span> {step.name}
                  <span className="how-step__verb">{step.verb}</span>
                </h3>
                <p className="how-step__words">{step.words}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
