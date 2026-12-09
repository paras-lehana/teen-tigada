/**
 * The three agents' routes end to end on the real `buildApp` with a fake gateway and clock:
 * offline answers equal direct core calls, model answers carry provenance, the guards decide, a
 * past date is refused, each agent's prompt goes out as plain system and user text, and a plan
 * the Devil's Advocate sends back comes back fixed.
 * Expected values come from core; only the inputs are pinned.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INDIA_TIME_ZONE, PAST_DATE_MESSAGE, addDaysIso, localDate } from '../../core/dates.js';
import { mastermindOffline, workhorseOffline } from '../../core/planner/offline.js';
import { advocatePrompt, mastermindPrompt } from '../../core/planner/prompts.js';
import { repairPlan } from '../../core/planner/repair.js';
import { buildReview } from '../../core/planner/risks.js';
import {
  type EventPlan,
  type ModelRisks,
  advocateResponseSchema,
  eventDetailsSchema,
  mastermindResponseSchema,
  workhorseResponseSchema,
} from '../../core/schemas/planner.js';
import {
  AI_ENV,
  type GatewayBody,
  START_MS,
  TEST_MODELS,
  TEST_NONCE,
  completion,
  makeApp,
} from './helpers.js';

const TODAY = localDate(START_MS, INDIA_TIME_ZONE);
/** Pinned input: an outdoor birthday a month away. */
const EVENT_INPUT = {
  eventType: 'birthday_party',
  date: addDaysIso(TODAY, 30),
  budget: 120_000,
  guests: 60,
  venue: 'outdoor',
} as const;
const EVENT = eventDetailsSchema.parse(EVENT_INPUT);
const STEPS = mastermindOffline(EVENT, TODAY);
const PLAN = workhorseOffline(EVENT, TODAY);
/** The offline draft with every line raised by ₹1,000: over budget, so it is sent back. */
const OVERSPENT: EventPlan = {
  ...PLAN,
  budget: PLAN.budget.map((line) => ({ ...line, amount: line.amount + 1_000 })),
};

/** Which agent a gateway call is for, read from the system prompt. */
function agentOf(body: GatewayBody): 'mastermind' | 'workhorse' | 'advocate' {
  const text = body.messages.find((m) => m.role === 'system')?.content ?? '';
  if (text.includes('You are the Mastermind')) return 'mastermind';
  return text.includes('You are the Workhorse') ? 'workhorse' : 'advocate';
}

/** A model that answers each agent with the given JSON. */
function model(answers: Record<ReturnType<typeof agentOf>, unknown>) {
  return (body: GatewayBody) => completion(JSON.stringify(answers[agentOf(body)]));
}

const RISKS: ModelRisks = {
  risks: [
    {
      area: 'checklist',
      severity: 'low',
      message: 'Guests may need shade.',
      fix: 'Hire a canopy.',
    },
  ],
};

describe('offline (no gateway configured)', () => {
  const { app, gateway } = makeApp();

  it('answers each agent with its offline twin, equal to a direct core call', async () => {
    const steps = await request(app).post('/api/trio/mastermind').send({ event: EVENT_INPUT });
    expect(mastermindResponseSchema.parse(steps.body)).toEqual({
      steps: STEPS,
      provenance: { source: 'offline' },
    });
    const plan = await request(app)
      .post('/api/trio/workhorse')
      .send({ event: EVENT_INPUT, steps: STEPS });
    expect(workhorseResponseSchema.parse(plan.body).plan).toEqual(PLAN);
    const review = await request(app)
      .post('/api/trio/advocate')
      .send({ event: EVENT_INPUT, plan: PLAN });
    expect(advocateResponseSchema.parse(review.body)).toEqual({
      review: buildReview(EVENT, PLAN, TODAY, undefined),
      provenance: { source: 'offline' },
    });
    expect(gateway.calls).toHaveLength(0);
  });

  it('repairs a plan sent back, offline', async () => {
    const issues = buildReview(EVENT, OVERSPENT, TODAY, undefined).issues;
    const res = await request(app)
      .post('/api/trio/workhorse')
      .send({ event: EVENT_INPUT, steps: STEPS, previous: OVERSPENT, issues });
    expect(res.body.plan).toEqual(repairPlan(EVENT, OVERSPENT, issues, TODAY));
  });

  const past = { ...EVENT_INPUT, date: addDaysIso(TODAY, -1) };
  it.each([
    ['/api/trio/mastermind', { event: past }],
    ['/api/trio/workhorse', { event: past, steps: STEPS }],
    ['/api/trio/advocate', { event: past, plan: PLAN }],
  ])('refuses a date before today in India on %s', async (path, body) => {
    const res = await request(app).post(path).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: 'VALIDATION_FAILED', message: PAST_DATE_MESSAGE });
  });

  it('accepts today itself', async () => {
    const res = await request(app)
      .post('/api/trio/mastermind')
      .send({ event: { ...EVENT_INPUT, date: TODAY } });
    expect(res.status).toBe(200);
  });
});

describe('live (fake gateway)', () => {
  it('returns model answers with provenance and a fenced, dated prompt', async () => {
    const { app, gateway } = makeApp({
      env: AI_ENV,
      script: model({ mastermind: STEPS, workhorse: PLAN, advocate: RISKS }),
    });
    const steps = await request(app).post('/api/trio/mastermind').send({ event: EVENT_INPUT });
    expect(steps.body.provenance).toMatchObject({ source: 'gemini', model: TEST_MODELS[0] });
    expect(JSON.stringify(gateway.calls[0]?.body.messages)).toContain(`Today in India is ${TODAY}`);
    const review = await request(app)
      .post('/api/trio/advocate')
      .send({ event: EVENT_INPUT, plan: PLAN });
    expect(review.body.review).toEqual(buildReview(EVENT, PLAN, TODAY, RISKS));
    expect(review.body.review.issues.at(-1)).toMatchObject({ id: 'risk-1', source: 'model' });
  });

  it("sends each agent core's prompt as plain-text system and user messages", async () => {
    const { app, gateway } = makeApp({
      env: AI_ENV,
      script: model({ mastermind: STEPS, workhorse: PLAN, advocate: RISKS }),
    });
    await request(app).post('/api/trio/mastermind').send({ event: EVENT_INPUT });
    await request(app).post('/api/trio/advocate').send({ event: EVENT_INPUT, plan: PLAN });
    const expected = [
      mastermindPrompt({ event: EVENT, today: TODAY }, TEST_NONCE),
      advocatePrompt({ event: EVENT, plan: PLAN, today: TODAY }, TEST_NONCE),
    ].map(({ system, user }) => [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ]);
    expect(gateway.calls.map((call) => call.body.messages)).toEqual(expected);
  });

  it('falls back offline when the Mastermind misses a plan area (code decides)', async () => {
    const partial = { ...STEPS, steps: STEPS.steps.filter((s) => s.area !== 'budget') };
    const { app, logs } = makeApp({
      env: AI_ENV,
      script: model({ mastermind: partial, workhorse: PLAN, advocate: RISKS }),
    });
    const res = await request(app).post('/api/trio/mastermind').send({ event: EVENT_INPUT });
    expect(res.body).toEqual({ steps: STEPS, provenance: { source: 'offline' } });
    expect(logs.lines.join('\n')).toContain('"reason":"guard_rejected"');
  });

  it('sends an overspent draft back, then answers the fix with a plan the rules approve', async () => {
    const { app } = makeApp({
      env: AI_ENV,
      script: model({ mastermind: STEPS, workhorse: OVERSPENT, advocate: { risks: [] } }),
    });
    const draft = await request(app)
      .post('/api/trio/workhorse')
      .send({ event: EVENT_INPUT, steps: STEPS });
    expect(draft.body.plan).toEqual(OVERSPENT);
    expect(draft.body.provenance.source).toBe('gemini');
    const first = await request(app)
      .post('/api/trio/advocate')
      .send({ event: EVENT_INPUT, plan: OVERSPENT });
    expect(first.body.review.verdict).toBe('send_back');
    expect(first.body.review.issues.map((i: { id: string }) => i.id)).toContain('budget-over');
    const { issues } = first.body.review;
    const fixed = await request(app)
      .post('/api/trio/workhorse')
      .send({ event: EVENT_INPUT, steps: STEPS, previous: OVERSPENT, issues });
    // The model repeated its mistake, so the guard rejected it and the offline repair answered.
    expect(fixed.body.provenance).toEqual({ source: 'offline' });
    const second = await request(app)
      .post('/api/trio/advocate')
      .send({ event: EVENT_INPUT, plan: fixed.body.plan });
    expect(second.body.review.verdict).toBe('approved');
  });
});
