/**
 * One answer from Trishund: its words, its card, what the page did, its source and its tools.
 *
 * Responsibility: the reply with its line breaks, bullets and bold (RichText); a "Stopped by
 * the shield" tag on a blocked message; the tool card; the line saying what the action did; a
 * "Plan it now" button when the reply offers to run the plan (never run by itself); the
 * provenance line (for a blocked message, that no AI was used); read-aloud and 👍/👎
 * (ReplyTools); follow-up chips on the newest answer.
 * Boundary: markup only; the page effects are the caller's.
 */
import { type ReactElement, useState } from 'react';
import type { VoiceLanguage } from '../../../core/schemas/index.js';
import { Button } from '../../components/Button.js';
import { ProvenanceBadge } from '../../components/ProvenanceBadge.js';
import { ASSISTANT_NAME, NO_PLANNER_NOTE, PLAN_NOW_LABEL } from '../assistant-words.js';
import { ReplyTools } from './ReplyTools.js';
import { RichText } from './RichText.js';
import { SuggestionChips } from './SuggestionChips.js';
import type { AssistantMessage, Vote } from '../thread.js';
import { ToolCardView } from './ToolCardView.js';

export interface ReplyBubbleProps {
  readonly message: AssistantMessage;
  /** The newest message in the thread: it shows the follow-up chips. */
  readonly latest: boolean;
  readonly busy: boolean;
  readonly language: VoiceLanguage;
  readonly onAsk: (text: string) => void;
  readonly onVote: (id: string, vote: Vote) => void;
  readonly onPlanNow: () => boolean;
}

export function ReplyBubble({
  message,
  latest,
  busy,
  language,
  onAsk,
  onVote,
  onPlanNow,
}: ReplyBubbleProps): ReactElement {
  const { reply, note } = message;
  const [planNote, setPlanNote] = useState<string | undefined>(undefined);

  return (
    <div className="assistant-msg assistant-msg--bot">
      <span className="visually-hidden">{ASSISTANT_NAME} says: </span>
      {reply.blocked === true ? <p className="assistant-msg__tag">Stopped by the shield</p> : null}
      <RichText text={reply.reply} />
      {reply.card === undefined ? null : <ToolCardView card={reply.card} />}
      {note === undefined ? null : <p className="assistant-msg__note">{note}</p>}
      {reply.action?.type === 'run_plan' ? (
        <div className="assistant-msg__plan">
          <Button
            variant="primary"
            onClick={() => {
              setPlanNote(onPlanNow() ? undefined : NO_PLANNER_NOTE);
            }}
          >
            {PLAN_NOW_LABEL}
          </Button>
          {planNote === undefined ? null : <p className="assistant-msg__note">{planNote}</p>}
        </div>
      ) : null}
      <ProvenanceBadge
        provenance={reply.provenance}
        verb="Answered"
        blocked={reply.blocked === true}
      />
      <ReplyTools
        text={reply.reply}
        vote={message.vote}
        language={language}
        onVote={(vote) => {
          onVote(message.id, vote);
        }}
      />
      {latest ? (
        <SuggestionChips
          label="Follow-up questions"
          chips={reply.suggestions}
          disabled={busy}
          onPick={onAsk}
        />
      ) : null}
    </div>
  );
}
