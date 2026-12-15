/**
 * The method page: what the three agents do, what the Devil's Advocate checks with code and what
 * it asks the AI, who wrote each answer, privacy, and the live AI set-up.
 *
 * Responsibility: the honest "how it works" a first-time visitor reads once. Boundary: words
 * only; every rule named here is one `src/core/planner/` tests, and the number of fix rounds comes
 * from the contract, never retyped.
 */
import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT } from '../../core/product.js';
import { MAX_FIX_ROUNDS } from '../../core/schemas/index.js';
import { AiSetupNote } from '../components/AiSetupNote.js';
import { Card } from '../components/Card.js';
import { ELEMENT_IDS } from '../lib/element-ids.js';
import { usePageTitle } from '../lib/use-page-title.js';
import { SUBMIT_LABEL } from '../planner/labels.js';

/** What each of the three agents does, with the real number of fix rounds. */
function AgentsCard(): ReactElement {
  return (
    <Card title="The three agents">
      <ul>
        <li>
          <strong>Mastermind</strong> breaks the job into steps for the schedule, the budget split
          and the checklist, and assigns them.
        </li>
        <li>
          <strong>Workhorse</strong> completes each step: the event-day schedule, a budget split in
          whole rupees and a checklist with a due date for every task.
        </li>
        <li>
          <strong>Devil’s Advocate</strong> checks the work and sends it back to be fixed, up to{' '}
          {MAX_FIX_ROUNDS} times, then approves it or shows what is still open.
        </li>
      </ul>
    </Card>
  );
}

/** What the Devil's Advocate checks with code, what it asks the AI, and what only you decide. */
function ChecksCard(): ReactElement {
  return (
    <Card title="What the Devil’s Advocate checks">
      <h3>Checked by code, every time</h3>
      <ul>
        <li>The budget lines add up to exactly your budget, with at least 5% kept spare.</li>
        <li>Enough money for food for every guest, for this kind of event.</li>
        <li>No timings that clash, run out of order or end before they start.</li>
        <li>No task that is already too late for your date, and a task for every funded line.</li>
        <li>
          No loudspeakers in the open after 10 PM: India’s Noise Pollution (Regulation and Control)
          Rules, 2000 do not allow them between 10 PM and 6 AM.
        </li>
      </ul>
      <h3>Reviewed by the AI</h3>
      <ul>
        <li>Risks the rules cannot see: weather, permissions, safety, food and your notes.</li>
        <li>
          Its risks can send the plan back on the first review; after that they are shown as advice,
          and the tested rules decide.
        </li>
      </ul>
      <p>
        Problems only you can solve, such as a budget too small for the guests or a date too close,
        are shown as “Needs your decision”.
      </p>
    </Card>
  );
}

export function AboutPage(): ReactElement {
  usePageTitle(
    'About',
    '/about',
    'How the Mastermind, Workhorse and Devil’s Advocate plan and check your event, what code checks on every plan, who wrote each answer, and your privacy.',
  );
  return (
    <div className="stack reading">
      <h1>How {PRODUCT.name} works</h1>
      <p className="lead">{PRODUCT.pitch}</p>
      <p>
        Trishund means “three trunks”, like the three-trunked Ganesha, the remover of obstacles that
        Indian events begin with. Here three agents work as one head and check each other, so the
        plan comes out right.
      </p>

      <AgentsCard />
      <ChecksCard />

      <Card title="Who wrote each answer">
        <p>
          Every turn carries a badge. “with Gemini” names the model and how long the whole wait
          took, or “saved answer” when the server already had that answer. “Offline helper” means
          fixed rules answered, and says why: no AI key, today’s free allowance used up, the AI did
          not answer, or its answer broke a rule. The planner never stops working when the AI does.
        </p>
      </Card>

      <Card title="Your privacy">
        <ul>
          <li>No account and no sign-in.</li>
          <li>
            Phone numbers, emails and ID numbers (Aadhaar, PAN, bank and card numbers) in your notes
            are hidden before any text reaches the AI.
          </li>
        </ul>
      </Card>

      <Card title="AI set-up on this server">
        <AiSetupNote />
      </Card>

      <p>Information, not advice: confirm venue rules, permissions and prices locally.</p>
      <p>
        <Link className="button button--primary" to={`/#${ELEMENT_IDS.planner}`}>
          {SUBMIT_LABEL}
        </Link>
      </p>
    </div>
  );
}
