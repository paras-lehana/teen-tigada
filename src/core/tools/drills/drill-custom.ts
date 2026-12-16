/**
 * The general Plan B: something went wrong that no standard drill covers.
 *
 * Responsibility: a base code can stand behind when the words name a problem (something broken,
 * lost or not ready, or guests who need something now) but no drill fits. The schedule stays as
 * planned, or, when the message gives minutes, the main block starts late or moves back; no money
 * moves; and three plain steps come from the plan: one person takes charge, the host keeps the
 * programme going, the guests get one short update. The model may then write the words for the
 * exact situation, which plan-b-check.ts checks. Boundary: pure; drills.ts assembles it.
 */
import { type DrillCase, type DrillContext, at, blockAt, mainIndex } from './drill-context.js';
import { recoverBlock } from './drill-recover.js';

/** How long a general problem is assumed to hold the main block up, when the words give minutes. */
export const CUSTOM_DELAY = 15;

/**
 * A general Plan B on the plan: `timed` when the message gave minutes, so the main block waits.
 * @example
 * customBase(context, false).title; // 'Plan B: something went wrong'
 */
export function customBase(context: DrillContext, timed: boolean): DrillCase {
  const index = mainIndex(context.spans);
  const block = blockAt(context.spans, index);
  const fix = timed ? recoverBlock(context, index) : undefined;
  const starts = fix?.spans.find((span) => span.title === block.title) ?? block;
  return {
    title: 'Plan B: something went wrong',
    cascade: [
      `"${block.title}" at ${at(block.from)} is the block most at risk if this is not sorted quickly.`,
      fix?.effect ?? 'Guests notice a pause fastest; a short, calm update keeps them with you.',
    ],
    recovery: [
      'Ask one volunteer to take charge of the problem, and the host to keep the programme going.',
      fix?.step ??
        `Keep "${block.title}" at ${at(block.from)} unless the problem stops it; then run the next block first.`,
      'Give the guests one short, calm update, and keep water going.',
    ],
    spans: fix?.spans ?? context.spans,
    moves: [],
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: something went wrong. One of you take charge of it; the rest stay at your posts and keep guests comfortable. "${block.title}" is at ${at(starts.from)}.`,
      },
      {
        to: 'Host',
        text: `Heads up: a problem is being sorted. Please keep the programme going; "${block.title}" is at ${at(starts.from)}.`,
      },
      { to: 'Guests', text: 'A small hiccup is being sorted. Thank you for your patience!' },
    ],
  };
}
