/**
 * State for the example job "summarise" (delete or adapt at 09:45).
 *
 * Responsibility: the form's input check (core's request schema, so the browser and the server
 * agree) and the request lifecycle: idle, loading, done or error, with a retry of the last text.
 * Boundary: one request at a time (lib/use-latest-request.ts aborts the stale one); the words a
 * reader sees for a failure come from lib/api.ts.
 */
import { useCallback, useRef, useState } from 'react';
import {
  MAX_SUMMARISE_INPUT_CHARS,
  type SummariseResponse,
  summariseRequestSchema,
} from '../../core/schemas/index.js';
import { useLatestRequest } from '../lib/use-latest-request.js';
import { summarise } from './api.js';

export type SummariseState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'done'; readonly response: SummariseResponse }
  | { readonly status: 'error'; readonly message: string };

export interface SummariseController {
  readonly state: SummariseState;
  readonly run: (text: string) => void;
  readonly retry: () => void;
}

const INPUT_FORMAT = new Intl.NumberFormat('en-IN');
export const EMPTY_INPUT_MESSAGE = 'Enter some text to summarise, or try a sample.';
export const LONG_INPUT_MESSAGE = `Keep the text under ${INPUT_FORMAT.format(MAX_SUMMARISE_INPUT_CHARS)} characters.`;

/**
 * What is wrong with the typed text, in the reader's words, or undefined when it can be sent.
 * @example
 * summariseInputError('   '); // 'Enter some text to summarise, or try a sample.'
 * summariseInputError('Rent is due on the 5th.'); // undefined
 */
export function summariseInputError(text: string): string | undefined {
  const parsed = summariseRequestSchema.safeParse({ text });
  if (parsed.success) return undefined;
  return parsed.error.issues.some((issue) => issue.code === 'too_big')
    ? LONG_INPUT_MESSAGE
    : EMPTY_INPUT_MESSAGE;
}

/**
 * The example job's state and actions for one page.
 * @example
 * const { state, run, retry } = useSummarise();
 */
export function useSummarise(): SummariseController {
  const runLatest = useLatestRequest();
  const [state, setState] = useState<SummariseState>({ status: 'idle' });
  const lastText = useRef<string | null>(null);

  const run = useCallback(
    (text: string) => {
      lastText.current = text;
      setState({ status: 'loading' });
      runLatest(
        (signal) => summarise({ text }, signal),
        (result) => {
          setState(
            result.ok
              ? { status: 'done', response: result.value }
              : { status: 'error', message: result.error.message },
          );
        },
      );
    },
    [runLatest],
  );

  const retry = useCallback(() => {
    if (lastText.current !== null) run(lastText.current);
  }, [run]);

  return { state, run, retry };
}
