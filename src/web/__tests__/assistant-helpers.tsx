/**
 * Assistant test helpers: a checked reply builder, the widget rendered inside the planner
 * session (optionally beside the real planner form), and the page APIs jsdom lacks.
 *
 * Responsibility: replies go through core's `assistantReplySchema`, so a contract change breaks
 * the tests loudly; `openAssistant` and `askTyped` drive the widget as a person would.
 * Boundary: helpers only; no assertions.
 */
import type { ReactNode } from 'react';
import { type RenderResult, screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { vi } from 'vitest';
import {
  type AssistantReply,
  type VoiceReply,
  assistantReplySchema,
  voiceReplySchema,
} from '../../core/schemas/index.js';
import { AssistantWidget } from '../assistant/AssistantWidget.js';
import { LAUNCHER_LABEL } from '../assistant/assistant-words.js';
import { PlannerJob } from '../planner/PlannerJob.js';
import { PlannerSessionProvider } from '../planner/planner-session.js';
import { GEMINI_PROVENANCE, LAZY_PART_MS, renderAt } from './helpers.js';

export const PANEL_NAME = 'Trishund · Online';
export const QUESTION_BOX = 'Ask Trishund';

/**
 * A reply exactly as the server would send it.
 * @example
 * replyFixture({ reply: 'Hello.' }).suggestions; // []
 */
export function replyFixture(overrides: Partial<AssistantReply> = {}): AssistantReply {
  return assistantReplySchema.parse({
    reply: 'Here is what I found.',
    suggestions: [],
    provenance: GEMINI_PROVENANCE,
    ...overrides,
  });
}

/** A voice reply: what was heard, the answer and its speech. */
export function voiceReplyFixture(overrides: Partial<VoiceReply> = {}): VoiceReply {
  return voiceReplySchema.parse({ ...replyFixture(), transcript: 'namaste', ...overrides });
}

export interface RenderAssistantOptions {
  /** Render the real planner form beside the widget (for form fills and "Plan it now"). */
  readonly withPlanner?: boolean;
  /** Anything else on the page, such as a control to move focus to. */
  readonly extra?: ReactNode;
}

/** The widget inside the planner session and a memory router at "/". */
export function renderAssistant(options: RenderAssistantOptions = {}): RenderResult {
  return renderAt(
    <PlannerSessionProvider>
      {options.withPlanner === true ? <PlannerJob /> : null}
      {options.extra}
      <AssistantWidget />
    </PlannerSessionProvider>,
  );
}

/**
 * jsdom has no media queries and no scrolling: a desktop answer and a no-op scroll. Each test
 * also starts with no saved thread: the last test's widget can still save its thread after that
 * test's afterEach and before it unmounts.
 */
export function stubPageApis(): void {
  window.sessionStorage.clear();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query }));
  Element.prototype.scrollIntoView = vi.fn();
}

/** Undo stubPageApis and forget the thread. */
export function clearPageApis(): void {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  window.sessionStorage.clear();
}

/** Presses the launcher; returns the panel once its lazily loaded code has drawn it. */
export async function openAssistant(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: LAUNCHER_LABEL }));
  return screen.findByRole('dialog', { name: PANEL_NAME }, { timeout: LAZY_PART_MS });
}

/** Types a question into the open panel and presses Enter. */
export async function askTyped(user: UserEvent, text: string): Promise<void> {
  await user.type(screen.getByRole('textbox', { name: QUESTION_BOX }), `${text}{Enter}`);
}
