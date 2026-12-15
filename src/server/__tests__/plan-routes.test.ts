/**
 * The saved-plan routes on the real `buildApp`, and one plan carried between the website and the
 * WhatsApp group: save, open, a newer version, a clash, undo, delete; the server judges every
 * version itself, and no plan ID reaches the log.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TODAY, eventOf, goodPlan } from '../../core/__tests__/planner-fixtures.js';
import {
  type SavedPlan,
  type SharedPlan,
  planStampSchema,
  savedPlanSchema,
} from '../../core/plans/plan-contracts.js';
import { converse } from '../assistant/brain.js';
import { CHANGED_MEANWHILE, keepPlan, memoryOf } from '../assistant/saved-plans.js';
import { createShieldLog } from '../assistant/shield-log.js';
import { type ChatMemory, EMPTY_MEMORY } from '../assistant/types.js';
import { createJobRunner } from '../genai/job-runner.js';
import { createOfflineLlmClient } from '../genai/llm-client.js';
import { type PlanStore, createPlanStore } from '../plans/plan-store.js';
import { START_MS, TEST_NONCE, type TestApp, collectLogs, makeApp } from './helpers.js';

const PLANS = '/api/plans';

function sharedOf(guests = 50): SharedPlan {
  const event = eventOf({ guests });
  return { event, plan: goodPlan(event), review: { verdict: 'approved', issues: [] }, locks: [] };
}

async function saved(test: TestApp, shared: object = sharedOf()) {
  const res = await request(test.app).post(PLANS).send(shared);
  expect(res.status).toBe(201);
  return planStampSchema.parse(res.body);
}

describe('/api/plans', () => {
  it('saves, opens, replaces and deletes a plan', async () => {
    const test = makeApp();
    const { id, rev } = await saved(test);
    const opened = await request(test.app).get(`${PLANS}/${id}`);
    expect(savedPlanSchema.parse(opened.body).shared.event.guests).toBe(50);
    const put = await request(test.app)
      .put(`${PLANS}/${id}`)
      .send({ baseRev: rev, shared: sharedOf(80) });
    expect(put.body).toMatchObject({ id, rev: 2, source: 'web' });
    const look = await request(test.app).get(`${PLANS}/${id}/revision`);
    expect(planStampSchema.parse(look.body).rev).toBe(2);
    const gone = await request(test.app).delete(`${PLANS}/${id}`).send({});
    expect(gone.body).toEqual({ deleted: true });
    expect((await request(test.app).get(`${PLANS}/${id}`)).status).toBe(404);
    expect(test.logs.lines.join('\n')).not.toContain(id);
  });

  it('answers 409 to a save made from an older version, and 404 to an unknown ID', async () => {
    const test = makeApp();
    const { id } = await saved(test);
    const body = { baseRev: 1, shared: sharedOf(60) };
    await request(test.app).put(`${PLANS}/${id}`).send(body);
    const clash = await request(test.app).put(`${PLANS}/${id}`).send(body);
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('CONFLICT');
    for (const unknown of ['TT-2222-3333', 'nonsense']) {
      expect((await request(test.app).put(`${PLANS}/${unknown}`).send(body)).status).toBe(404);
      expect((await request(test.app).get(`${PLANS}/${unknown}/revision`)).status).toBe(404);
      expect((await request(test.app).delete(`${PLANS}/${unknown}`).send({})).status).toBe(404);
    }
  });

  it('judges a plan itself, whatever verdict the browser sent', async () => {
    const test = makeApp();
    const shared = sharedOf();
    const budget = shared.plan.budget.map((line) => ({ ...line, amount: 1 }));
    const { id } = await saved(test, { ...shared, plan: { ...shared.plan, budget } });
    const opened = await request(test.app).get(`${PLANS}/${id}`);
    expect(opened.body.shared.review.verdict).toBe('send_back');
  });

  it('refuses another site, a plan that breaks the contract and too many calls', async () => {
    const test = makeApp();
    const cross = await request(test.app)
      .post(PLANS)
      .set('Sec-Fetch-Site', 'cross-site')
      .send(sharedOf());
    expect(cross.status).toBe(403);
    expect((await request(test.app).post(PLANS).send({ plan: {} })).status).toBe(400);
    let last = 200;
    for (let i = 0; i < 70; i += 1) {
      last = (await request(test.app).get(`${PLANS}/TT-2222-3333`)).status;
    }
    expect(last).toBe(429);
  });
});

function chatOn(plans: PlanStore) {
  const llm = createOfflineLlmClient();
  const { logger } = collectLogs();
  const deps = {
    llm,
    plannerLlm: llm,
    runner: createJobRunner({ llm, newNonce: () => TEST_NONCE, logger }),
    newNonce: () => TEST_NONCE,
    logger,
    shield: createShieldLog(() => START_MS),
    plans,
  };
  return (
    message: string,
    memory: ChatMemory = EMPTY_MEMORY,
    source: 'web' | 'whatsapp' = 'whatsapp',
  ) => converse(deps, { message, memory, source, history: [], today: TODAY });
}

describe('one plan on the website and on WhatsApp', () => {
  const setUp = (): { plans: PlanStore; plan: SavedPlan; say: ReturnType<typeof chatOn> } => {
    const plans = createPlanStore({ now: () => START_MS });
    return { plans, plan: plans.create(sharedOf(), 'web'), say: chatOn(plans) };
  };

  it('opens by its ID, changes under the same ID, and undoes', async () => {
    const { plans, plan, say } = setUp();
    const opened = await say(`Trishund, open plan ${plan.id}`);
    expect(opened.reply).toMatchObject({ planId: plan.id, provenance: { reason: 'not_needed' } });
    expect(opened.reply.card?.title).toContain('50 guests');
    const changed = await say('50 more guests', opened.memory);
    expect(changed.reply.planId).toBe(plan.id);
    expect(plans.read(plan.id)).toMatchObject({ rev: 2, source: 'whatsapp' });
    expect(plans.read(plan.id)?.shared.event.guests).toBe(100);
    const undone = await say('undo', changed.memory);
    expect(undone.reply.reply).toContain('Undone');
    expect(plans.read(plan.id)?.shared.event.guests).toBe(50);
    expect((await say('undo', undone.memory)).reply.reply).toContain('nothing to undo');
  });

  it('opens and answers in one message, and says when there is no such plan', async () => {
    const { plans, plan, say } = setUp();
    const both = await say(`${plan.id} 20 more guests`);
    expect(both.reply.card?.title).toBe('What changes');
    expect(plans.read(plan.id)?.shared.event.guests).toBe(70);
    const none = await say('open TT-2222-3333', both.memory);
    expect(none.reply.reply).toContain('could not find plan TT-2222-3333');
    expect(none.memory.planId).toBe(plan.id);
  });

  it('works on what the website saved last', async () => {
    const { plans, plan, say } = setUp();
    const { memory } = await say(plan.id);
    plans.save(plan.id, 1, sharedOf(200), 'web');
    const next = await say('10 more guests', memory);
    expect(next.memory.event?.guests).toBe(210);
  });

  it('gives a plan made on WhatsApp its own ID, and says it when asked', async () => {
    const { plans, say } = setUp();
    const made = await say('plan a birthday party on 2027-03-07 for 40 people, budget 60000');
    const id = made.reply.planId ?? '';
    expect(plans.read(id)).toMatchObject({ rev: 1, source: 'whatsapp' });
    const asked = await say('what is my plan id?', made.memory);
    expect(asked.reply).toMatchObject({ tool: 'saved_plan', planId: id });
    expect((await say('what is my plan id?')).reply.reply).toContain('no saved plan here yet');
  });

  it('names the ID of a new plan made where an older plan was open, even at the same revision', async () => {
    const { plans, plan, say } = setUp();
    const { memory } = await say(plan.id);
    const made = await say(
      'plan a birthday party on 2027-03-07 for 40 people, budget 60000',
      memory,
    );
    expect(made.reply.planId).toBeDefined();
    expect(made.reply.planId).not.toBe(plan.id);
    expect(plans.read(made.reply.planId ?? '')).toMatchObject({ rev: 1, source: 'whatsapp' });
    expect(plans.read(plan.id)?.rev).toBe(1);
  });

  it('keeps chatting about a plan someone deleted, without its ID', async () => {
    const { plans, plan, say } = setUp();
    const { memory } = await say(plan.id);
    plans.remove(plan.id);
    const next = await say('10 more guests', memory);
    expect(next.memory.event?.guests).toBe(60);
    expect(next.memory.planId).toBeUndefined();
  });

  it('never overwrites a version saved on the website meanwhile', () => {
    const { plans, plan } = setUp();
    const before = memoryOf(plan);
    plans.save(plan.id, 1, sharedOf(200), 'web');
    const changed = sharedOf(60);
    const kept = keepPlan(plans, {
      before,
      after: { ...before, ...changed },
      made: false,
      source: 'whatsapp',
      today: TODAY,
    });
    expect(kept).toMatchObject({ clash: true, memory: { rev: 2, event: { guests: 200 } } });
    expect(CHANGED_MEANWHILE).toContain('newest version');
  });

  it('hands the website an action instead of taking the plan itself', async () => {
    const { plan, say } = setUp();
    const onPage = await say(`open plan ${plan.id}`, EMPTY_MEMORY, 'web');
    expect(onPage.reply.action).toEqual({ type: 'open_plan', planId: plan.id });
    expect(onPage.reply.planId).toBeUndefined();
    expect(onPage.memory).toEqual(EMPTY_MEMORY);
  });
});
