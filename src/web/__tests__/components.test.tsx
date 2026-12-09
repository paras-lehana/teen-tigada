/**
 * The shared components on their own: the busy guard, field wiring, provenance words, error
 * notice, loading, empty and live states, cards, and the AI set-up sentence.
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { setupWords, NO_MODEL_WORDS } from '../components/AiSetupNote.js';
import { Button } from '../components/Button.js';
import { Card } from '../components/Card.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorNotice } from '../components/ErrorNotice.js';
import { Field } from '../components/Field.js';
import { LiveRegion } from '../components/LiveRegion.js';
import { LoadingState, SLOW_AFTER_MS } from '../components/LoadingState.js';
import { ProvenanceBadge } from '../components/ProvenanceBadge.js';
import { GEMINI_PROVENANCE, HEALTH_REPLY } from './helpers.js';

describe('Button', () => {
  it('runs its action when not busy', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('stays focusable but ignores clicks and form submits while busy', async () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" busy onClick={onClick}>
          Send
        </Button>
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Send' });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Field', () => {
  it('labels the control and describes it with the error first, then the hint', () => {
    render(
      <Field id="note" label="Note" hint="Short" error="Too long">
        {(control) => <input {...control} />}
      </Field>,
    );
    const input = screen.getByLabelText('Note');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'note-error note-hint');
    expect(input).toHaveAccessibleDescription('Too long Short');
  });

  it('adds no description or invalid state when there is nothing to say', () => {
    render(
      <Field id="name" label="Name">
        {(control) => <input {...control} />}
      </Field>,
    );
    const input = screen.getByLabelText('Name');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input).not.toHaveAttribute('aria-invalid');
  });
});

describe('ProvenanceBadge', () => {
  it.each([
    [
      GEMINI_PROVENANCE,
      undefined,
      'Checked with Gemini · gemini-3.5-flash-lite · 1.2 s',
      'badge--gemini',
    ],
    [{ source: 'gemini' as const }, undefined, 'Checked with Gemini', 'badge--gemini'],
    [
      { source: 'offline' as const },
      undefined,
      'Offline helper · the AI model was not available',
      'badge--offline',
    ],
    [
      { source: 'offline' as const },
      'today’s free limit is used up',
      'Offline helper · today’s free limit is used up',
      'badge--offline',
    ],
  ])('reads %j as its words and class', (provenance, reason, words, className) => {
    render(<ProvenanceBadge provenance={provenance} verb="Checked" offlineReason={reason} />);
    const badge = screen.getByText(words).closest('p');
    expect(badge).toHaveClass('badge', className);
  });
});

describe('ErrorNotice', () => {
  it('is an alert with a retry that runs', async () => {
    const onRetry = vi.fn();
    render(<ErrorNotice message="The server is busy." onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The server is busy.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('offers no retry when none is given', () => {
    render(<ErrorNotice message="Nope." />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('states', () => {
  it('marks loading as busy, and announces only when asked', () => {
    const { rerender } = render(<LoadingState label="Working…" />);
    expect(screen.getByText('Working…').closest('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<LoadingState label="Working…" announce />);
    expect(screen.getByRole('status')).toHaveTextContent('Working…');
  });

  it('adds the slow hint only once the wait passes SLOW_AFTER_MS', () => {
    vi.useFakeTimers();
    try {
      render(<LoadingState label="Working…" slowHint="Still working." />);
      act(() => {
        vi.advanceTimersByTime(SLOW_AFTER_MS - 1);
      });
      expect(screen.queryByText('Still working.')).not.toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByText('Still working.')).toHaveAttribute('aria-live', 'polite');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows an empty state title and its guidance', () => {
    render(
      <EmptyState title="Nothing yet.">
        <p>Try a sample.</p>
      </EmptyState>,
    );
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument();
    expect(screen.getByText('Try a sample.')).toBeInTheDocument();
  });

  it('keeps one polite live region whose text changes', () => {
    const { rerender } = render(<LiveRegion message="" />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    rerender(<LiveRegion message="Done." />);
    expect(region).toHaveTextContent('Done.');
  });
});

describe('Card', () => {
  it('is a region named by its heading when titled', () => {
    render(
      <Card title="Inputs" headingLevel={3}>
        <p>Body</p>
      </Card>,
    );
    expect(screen.getByRole('region', { name: 'Inputs' })).toContainElement(
      screen.getByText('Body'),
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Inputs' })).toBeInTheDocument();
  });

  it('is a plain panel without a title', () => {
    render(
      <Card>
        <p>Body</p>
      </Card>,
    );
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});

describe('setupWords', () => {
  it.each([
    [
      HEALTH_REPLY.ai,
      'Answers come from Gemini, trying gemini-3.5-flash-lite, then gemini-3.1-flash-lite. If none answers, the offline helper does.',
    ],
    [
      { configured: true, models: ['gemini-3.5-flash-lite'] },
      'Answers come from Gemini, trying gemini-3.5-flash-lite. If none answers, the offline helper does.',
    ],
    [{ configured: true, models: [] }, NO_MODEL_WORDS],
    [{ configured: false, models: ['gemini-3.5-flash-lite'] }, NO_MODEL_WORDS],
  ])('describes %j', (ai, words) => {
    expect(setupWords({ ...HEALTH_REPLY, ai })).toBe(words);
  });
});
