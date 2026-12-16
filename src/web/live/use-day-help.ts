/**
 * The state of "Something happened?": the words, the answer, and whether it is applied.
 *
 * Responsibility: one place for the box, its quick choices and a guest's message to ask from; an
 * answer is announced, applied to the plan through the edit layer as one undoable edit, and put
 * back by Undo. When the Plan B fits the words only partly, words written for them are asked for
 * and, once checked, replace the answer unless it was applied or asked again meanwhile.
 * Boundary: state only; reading the words is day-help.ts's, the plan and its edits are the
 * planner session's, the written Plan B is the toolkit's requestPlanB.
 */
import { useRef, useState } from 'react';
import { needsWriting } from '../../core/tools/drills/drills.js';
import { useLatestRequest } from '../lib/use-latest-request.js';
import type { TrioResult } from '../planner/orchestrate.js';
import type { PlanEdits } from '../planner/use-plan-edits.js';
import { WRITING_NOTICE, requestPlanB } from '../toolkit/a/use-plan-b.js';
import { type DayAnswer, answerDay } from './day-help.js';

export type DayEdits = Pick<PlanEdits, 'applyEdit' | 'undo' | 'canUndo' | 'lastEdit' | 'locks'>;

export interface DayHelp {
  readonly words: string;
  readonly setWords: (words: string) => void;
  readonly answer: DayAnswer | undefined;
  readonly applied: boolean;
  /** True while a Plan B for the exact words is being written. */
  readonly writing: boolean;
  /** Answers these words and shows them in the box. */
  readonly ask: (words: string) => void;
  readonly apply: () => void;
  readonly undo: () => void;
}

/** An edit's name quotes the words; a long message is cut. */
const MAX_LABEL_WORDS = 80;

/** What the live region says for an answer. */
function announcement(answer: DayAnswer): string {
  switch (answer.kind) {
    case 'drill':
      return `${answer.drill.title}: a Plan B is ready.`;
    case 'change':
      return answer.impact.lines[0] ?? '';
    case 'error':
      return answer.message;
  }
}

/**
 * The box's state and actions over the plan on the dashboard.
 * @example
 * const help = useDayHelp(result, edits, setNotice);
 * help.ask('extend the games to 8 pm');
 */
export function useDayHelp(
  result: TrioResult,
  edits: DayEdits,
  onNotice: (message: string) => void,
): DayHelp {
  const [words, setWords] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<DayAnswer | undefined>(undefined);
  const [applied, setApplied] = useState(false);
  const [writing, setWriting] = useState(false);
  const run = useLatestRequest();
  /** The answer a written Plan B may still replace: cleared once applied or asked again. */
  const open = useRef<DayAnswer | undefined>(undefined);

  /** Asks for words written for the situation; they replace the answer only while it is open. */
  function write(next: Extract<DayAnswer, { kind: 'drill' }>, text: string): void {
    setWriting(true);
    onNotice(WRITING_NOTICE);
    const ask = { result, locks: edits.locks, message: text, read: next.read, base: next.drill };
    run(
      (signal) => requestPlanB(ask, signal),
      (drill) => {
        setWriting(false);
        if (open.current !== next) return;
        const written = { ...next, drill };
        open.current = written;
        setAnswer(written);
        onNotice(announcement(written));
      },
    );
  }

  function ask(text: string): void {
    const next = answerDay(result, text, edits.locks);
    setWords(text);
    setAsked(text.trim().slice(0, MAX_LABEL_WORDS));
    setApplied(false);
    setWriting(false);
    setAnswer(next);
    open.current = next;
    onNotice(announcement(next));
    if (next.kind === 'drill' && needsWriting(next.read)) write(next, text);
  }

  function apply(): void {
    open.current = undefined;
    if (answer === undefined || answer.kind === 'error') return;
    const made = answer.kind === 'drill' ? answer.drill : answer.impact;
    const label = answer.kind === 'drill' ? answer.drill.title : `“${asked}”`;
    edits.applyEdit({ event: made.event, plan: made.plan, label });
    setApplied(true);
    onNotice(`Applied to your plan: ${label}`);
  }

  function undo(): void {
    edits.undo();
    setApplied(false);
    onNotice('Undone. The plan is back as it was.');
  }

  return { words, setWords, answer, applied, writing, ask, apply, undo };
}
