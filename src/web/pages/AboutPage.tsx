/**
 * The method page: what the product does, what the AI does and what code decides, who wrote each
 * answer, privacy, and the live AI set-up.
 *
 * Responsibility: the honest "how it works" a judge and a user read once. Boundary: generic
 * shell words that are true of the kit; at 09:45 the product's own method (its sources, its rules,
 * its boundary sentence) replaces them. Never state a number that was not measured.
 */
import type { ReactElement } from 'react';
import { PRODUCT } from '../../core/product.js';
import { AiSetupNote } from '../components/AiSetupNote.js';
import { Card } from '../components/Card.js';
import { usePageTitle } from '../lib/use-page-title.js';

export function AboutPage(): ReactElement {
  usePageTitle('About');
  return (
    <div className="stack reading">
      <h1>How {PRODUCT.name} works</h1>
      <p className="lead">{PRODUCT.pitch}</p>

      <Card title="The AI proposes, code decides">
        <ul>
          <li>The AI reads messy text and drafts an answer in a fixed shape.</li>
          <li>
            Code checks that shape, its lengths and every number it states against what you typed,
            before you see anything.
          </li>
          <li>
            Anything the app calculates (numbers, dates, rules) is worked out by code, not the AI.
          </li>
        </ul>
      </Card>

      <Card title="Who wrote each answer">
        <p>
          Every answer carries a badge. “with Gemini” names the model and how long it took. “Offline
          helper” means fixed rules wrote it, because the AI was unavailable or its draft failed a
          check. The app never stops working when the AI does.
        </p>
      </Card>

      <Card title="Your privacy">
        <ul>
          <li>No account and no sign-in.</li>
          <li>
            Phone numbers, emails and ID numbers (Aadhaar, PAN, bank and card numbers) are hidden
            before any text reaches the AI.
          </li>
          <li>Each answer’s “Why this?” panel lists what was hidden.</li>
        </ul>
      </Card>

      <Card title="AI set-up on this server">
        <AiSetupNote />
      </Card>

      <p>Information, not advice: check anything important with a qualified person.</p>
    </div>
  );
}
