/**
 * The Solo vs Trio tab: one plain AI prompt against the three agents, scored by the same code.
 *
 * Responsibility: score the trio's plan at once (no network); on "Run Solo", ask the server for
 * one plain prompt's plan (no agents, no planning rules), score it with the same scorePlan in this
 * browser and show both side by side, with Solo's provenance or, when there is no Solo plan, the
 * server's reason in words; a Solo result is never made up. Then the black box replay of the
 * trio's turns. Boundary: the one request goes through lib/api.ts; the scores are core's.
 */
import { type ReactElement, useMemo, useState } from 'react';
import {
  ASSISTANT_ROUTES,
  type ArenaReply,
  arenaReplySchema,
} from '../../../core/schemas/assistant.js';
import type { Provenance } from '../../../core/schemas/index.js';
import { ARENA_FULL_SCORE, type ArenaScore, scorePlan } from '../../../core/tools/arena.js';
import { Button } from '../../components/Button.js';
import { ProvenanceBadge } from '../../components/ProvenanceBadge.js';
import { type ApiResult, postJson } from '../../lib/api.js';
import { useLatestRequest } from '../../lib/use-latest-request.js';
import type { TrioResult } from '../../planner/orchestrate.js';
import type { ToolTabProps } from '../types.js';
import { ArenaCompare } from './ArenaCompare.js';
import { BlackBoxReplay } from './BlackBoxReplay.js';

/** The Solo route below /api (ASSISTANT_ROUTES lists the routes without the prefix). */
const SOLO_PATH = `/api${ASSISTANT_ROUTES.arenaSolo}`;
/** Said when the server answered but neither a plan nor a reason came with it. */
const NO_SOLO_PLAN_WORDS = 'The plain prompt gave no plan this time.';

/** Where the Solo run stands. */
type SoloState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running' }
  | { readonly kind: 'scored'; readonly score: ArenaScore; readonly provenance: Provenance }
  | { readonly kind: 'none'; readonly words: string; readonly provenance?: Provenance };

/** A reply as a state, scored with the trio's own event and day. */
function soloState(reply: ApiResult<ArenaReply>, result: TrioResult): SoloState {
  if (!reply.ok) return { kind: 'none', words: reply.error.message };
  const { plan, unavailable, provenance } = reply.value;
  if (plan === undefined) {
    return { kind: 'none', words: unavailable ?? NO_SOLO_PLAN_WORDS, provenance };
  }
  return { kind: 'scored', score: scorePlan(result.event, plan, result.today), provenance };
}

function soloWords(solo: SoloState, trio: ArenaScore): string {
  if (solo.kind === 'scored') {
    return `Solo scored ${String(solo.score.score)} out of ${String(ARENA_FULL_SCORE)}; the trio scored ${String(trio.score)}.`;
  }
  return solo.kind === 'none' ? `Solo could not run. ${solo.words}` : '';
}

function SoloStatus({ solo }: { readonly solo: SoloState }): ReactElement | null {
  if (solo.kind === 'scored')
    return <ProvenanceBadge provenance={solo.provenance} verb="Planned" />;
  if (solo.kind !== 'none') return null;
  return (
    <div className="notice arena__none">
      <p>
        <strong>Solo could not run.</strong> {solo.words}
      </p>
      {solo.provenance === undefined ? null : (
        <ProvenanceBadge provenance={solo.provenance} verb="Planned" />
      )}
    </div>
  );
}

export function ArenaTab({ result, turns, onNotice }: ToolTabProps): ReactElement {
  const trio = useMemo(
    () => scorePlan(result.event, result.plan, result.today),
    [result.event, result.plan, result.today],
  );
  const [solo, setSolo] = useState<SoloState>({ kind: 'idle' });
  const run = useLatestRequest();

  function runSolo(): void {
    setSolo({ kind: 'running' });
    onNotice('Asking one plain AI prompt for the same event…');
    run(
      (signal) => postJson(SOLO_PATH, arenaReplySchema, { event: result.event }, signal),
      (reply) => {
        const next = soloState(reply, result);
        setSolo(next);
        onNotice(soloWords(next, trio));
      },
    );
  }

  return (
    <div className="arena-tab stack">
      <p>
        The same event planned two ways: by the three agents, and by one plain AI prompt with no
        agents and no planning rules. Both plans are scored by the same code checks, here in your
        browser.
      </p>
      <div className="button-row">
        <Button variant="primary" busy={solo.kind === 'running'} onClick={runSolo}>
          {solo.kind === 'idle' ? 'Run Solo' : 'Run Solo again'}
        </Button>
      </div>
      <SoloStatus solo={solo} />
      <ArenaCompare trio={trio} solo={solo.kind === 'scored' ? solo.score : undefined} />
      <BlackBoxReplay turns={turns} onNotice={onNotice} />
    </div>
  );
}
