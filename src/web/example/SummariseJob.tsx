/**
 * The example job "summarise" as one block for a page (delete or adapt at 09:45).
 *
 * Responsibility: the form beside its result panel, which shows exactly one of: the empty state,
 * the busy state, the error with a retry, or the answer; plus the page's one polite live region.
 * Boundary: composition only; state lives in use-summarise.ts, markup in the form and result.
 */
import { type ReactElement, type ReactNode, useState } from 'react';
import { Card } from '../components/Card.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorNotice } from '../components/ErrorNotice.js';
import { LiveRegion } from '../components/LiveRegion.js';
import { LoadingState } from '../components/LoadingState.js';
import type { Sample } from './samples.js';
import { SummariseForm } from './SummariseForm.js';
import { SummaryResult } from './SummaryResult.js';
import { type SummariseState, useSummarise } from './use-summarise.js';

/**
 * What the live region says per state. Errors say nothing here: ErrorNotice is an alert, and a
 * second announcement would repeat it.
 */
/** What the busy state adds once the model is slower than usual (the server's fallback). */
const SLOW_HINT =
  'The AI model is slow right now. If it stays slow, the offline helper answers instead, within a minute.';

const STATUS_WORDS: Readonly<Record<SummariseState['status'], string>> = {
  idle: '',
  loading: 'Summarising your text…',
  done: 'Summary ready.',
  error: '',
};

function resultPanel(state: SummariseState, retry: () => void): ReactNode {
  switch (state.status) {
    case 'idle':
      return (
        <EmptyState title="Your summary will appear here.">
          <p>Paste some text or try a sample, then press Summarise.</p>
        </EmptyState>
      );
    case 'loading':
      return <LoadingState label="Summarising your text…" slowHint={SLOW_HINT} />;
    case 'error':
      return <ErrorNotice message={state.message} onRetry={retry} />;
    case 'done':
      return <SummaryResult response={state.response} />;
  }
}

export function SummariseJob(): ReactElement {
  const { state, run, retry } = useSummarise();
  const [sampleNote, setSampleNote] = useState('');

  function submit(text: string): void {
    setSampleNote('');
    run(text);
  }

  function sampleFilled(sample: Sample): void {
    setSampleNote(`Sample “${sample.label}” added to the text box. Press Summarise to run it.`);
  }

  return (
    <div className="work-area">
      <Card title="Your text">
        <SummariseForm
          busy={state.status === 'loading'}
          onSubmit={submit}
          onSample={sampleFilled}
        />
      </Card>
      <div>{resultPanel(state, retry)}</div>
      <LiveRegion message={sampleNote === '' ? STATUS_WORDS[state.status] : sampleNote} />
    </div>
  );
}
