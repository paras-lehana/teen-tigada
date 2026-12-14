/**
 * The rules the Devil's Advocate runs in code on every plan, grouped as money, timings and tasks.
 *
 * Responsibility: show each tested rule in plain words (core/planner/check-catalogue.ts), so the
 * reader knows which promises code keeps and which part an AI reads. Boundary: words only; the
 * rules themselves run on the server and in the offline helper, never in this component.
 */
import type { ReactElement } from 'react';
import {
  CHECK_GROUP_LABELS,
  type CheckGroup,
  RULE_CHECKS,
} from '../../core/planner/check-catalogue.js';
import { RISK_REVIEW_WORDS, RULE_COUNT } from './home-content.js';
import { tourTarget } from '../tour/tour-targets.js';

/** The groups in the order the page shows them. */
const GROUPS: readonly CheckGroup[] = ['money', 'time', 'tasks'];

export function RuleChecks(): ReactElement {
  return (
    <section
      className="home-section checks-home no-print"
      aria-labelledby="checks-home-title"
      {...tourTarget('rules')}
    >
      <p className="kicker">What code checks</p>
      <h2 id="checks-home-title">
        {RULE_COUNT} rules checked in code on every plan, not left to the AI
      </h2>
      <div className="checks-home__groups">
        {GROUPS.map((group) => (
          <section key={group} className={`check-group check-group--${group}`}>
            <h3 className="check-group__title">{CHECK_GROUP_LABELS[group]}</h3>
            <ul className="check-group__list plain-list">
              {RULE_CHECKS.filter((check) => check.group === group).map((check) => (
                <li key={check.words} className="check-group__item">
                  {check.words}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="checks-home__ai">{RISK_REVIEW_WORDS}</p>
    </section>
  );
}
