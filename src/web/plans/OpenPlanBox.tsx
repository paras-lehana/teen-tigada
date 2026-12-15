/**
 * "Have a plan ID?": type an ID from WhatsApp or another device and carry on here.
 *
 * Responsibility: one labelled field that takes an ID in any spelling (or the whole message it
 * came in), opens the plan as the page's plan, and says in words when there is none; a plan link
 * (?plan=TT-…) opens by itself once the page is the browser's own, and the ID then leaves the
 * address. Boundary: the field; opening is the planner session's.
 */
import {
  type ReactElement,
  type SubmitEvent,
  useCallback,
  useEffect,
  useId,
  useState,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { EXAMPLE_PLAN_ID, PLAN_PARAM, planIdIn } from '../../core/plans/plan-id.js';
import { Button } from '../components/Button.js';
import { Field } from '../components/Field.js';
import { useHydrated } from '../lib/use-hydrated.js';
import { usePlannerSession } from '../planner/planner-session.js';

export const NOT_AN_ID = `That does not look like a plan ID. It is TT- and eight letters and numbers, like ${EXAMPLE_PLAN_ID}.`;
/** A forwarded message holds the ID in its first line. */
const MAX_PASTED_CHARS = 300;

export function OpenPlanBox(): ReactElement {
  const fieldId = useId();
  const { openById } = usePlannerSession();
  const hydrated = useHydrated();
  const [params, setParams] = useSearchParams();
  const linked = hydrated ? params.get(PLAN_PARAM) : null;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  /** Opens the plan these words name; returns why it could not. */
  const openWords = useCallback(
    (words: string): Promise<string | undefined> => {
      const id = planIdIn(words);
      return id === undefined ? Promise.resolve(NOT_AN_ID) : openById(id);
    },
    [openById],
  );

  useEffect(() => {
    if (linked === null) return;
    // The ID opens the plan, so it should not stay in the address, the history or a screenshot.
    setParams(
      (now) => {
        now.delete(PLAN_PARAM);
        return now;
      },
      { replace: true },
    );
    void openWords(linked).then((problem) => {
      setError(problem);
      if (problem !== undefined) setText(linked);
    });
  }, [linked, openWords, setParams]);

  async function submit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    const problem = await openWords(text);
    setBusy(false);
    setError(problem);
    if (problem === undefined) setText('');
  }

  return (
    <form className="open-plan no-print" onSubmit={submit} noValidate>
      <Field
        id={fieldId}
        label="Have a plan ID?"
        hint={`Carry on with a plan from WhatsApp or another device, like ${EXAMPLE_PLAN_ID}.`}
        error={error}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={MAX_PASTED_CHARS}
            value={text}
            onChange={(change) => setText(change.target.value)}
          />
        )}
      </Field>
      <Button type="submit" busy={busy}>
        Open plan
      </Button>
    </form>
  );
}
