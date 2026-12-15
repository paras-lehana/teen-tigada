/**
 * The state of "Something happened?": the words, the answer, and whether it is applied.
 *
 * Responsibility: one place for the box, its quick choices and a guest's message to ask from; an
 * answer is announced, applied to the plan through the edit layer as one undoable edit, and put
 * back by Undo. Boundary: state only; reading the words is day-help.ts's, the plan and its edits
 * are the planner session's.
 */
import { useState } from 'react';
import type { TrioResult } from '../planner/orchestrate.js';
import type { PlanEdits } from '../planner/use-plan-edits.js';
import { type DayAnswer, answerDay } from './day-help.js';

export type DayEdits = Pick<PlanEdits, 'applyEdit' | 'undo' | 'canUndo' | 'lastEdit' | 'locks'>;

export interface DayHelp {
  readonly words: string;
  readonly setWords: (words: string) => void;
  readonly answer: DayAnswer | undefined;
  readonly applied: boolean;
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

  function ask(text: string): void {
    const next = answerDay(result, text, edits.locks);
    setWords(text);
    setAsked(text.trim().slice(0, MAX_LABEL_WORDS));
    setApplied(false);
    setAnswer(next);
    onNotice(announcement(next));
  }

  function apply(): void {
    if (answer === undefined || answer.kind === 'error') return;
    const made = answer.kind === 'drill' ? answer.drill : answer.impact;
    const label = answer.kind === 'drill' ? answer.drill.title : `Change: ${asked}`;
    edits.applyEdit({ event: made.event, plan: made.plan, label });
    setApplied(true);
    onNotice(`${label} is now your plan.`);
  }

  function undo(): void {
    edits.undo();
    setApplied(false);
    onNotice('Undone. The plan is back as it was.');
  }

  return { words, setWords, answer, applied, ask, apply, undo };
}
