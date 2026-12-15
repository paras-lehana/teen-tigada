/**
 * The assistant's tools run on the server (the key-protected API), and the voice routes with a
 * fake Sarvam: every plan tool answers with its card, the arena says when Solo had nothing, and a
 * recorded question is transcribed, answered and read aloud (silence gets its own reply).
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INDIA_TIME_ZONE, addDaysIso, localDate } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { voiceReplySchema } from '../../core/schemas/assistant.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import { buildApp } from '../app.js';
import { START_MS, TEST_NONCE, collectLogs, makeApp, makeConfig, requestUrl } from './helpers.js';

const TODAY = localDate(START_MS, INDIA_TIME_ZONE);
const EVENT = eventDetailsSchema.parse({
  eventType: 'college_fest',
  date: addDaysIso(TODAY, 60),
  budget: 200_000,
  guests: 300,
  venue: 'outdoor',
});
const CONTEXT = { event: EVENT, plan: workhorseOffline(EVENT, TODAY) };
const API_KEY = 'tool-api-key-for-tests-0123456789';
const AUTH = { authorization: `Bearer ${API_KEY}` };

describe('every plan tool on the server', () => {
  const app = makeApp({ env: { TT_API_KEYS: API_KEY } }).app;

  it.each([
    ['what_if', 'make it 350 guests', 'What changes'],
    ['drill', 'power cut at 7 PM', 'Plan B · '],
    ['budget_risk', '', 'Budget risk'],
    ['reality_check', '', 'Reality check'],
    ['event_kit', 'the sponsor email', 'Event kit'],
    ['tasks', '', 'Tasks · '],
    ['passport', '', 'Plan passport FP-'],
    ['explain_rules', '', 'The Devil’s Advocate’s'],
  ])('%s answers with its card', async (tool, message, title) => {
    const res = await request(app)
      .post(`/api/v1/tools/${tool}`)
      .set(AUTH)
      .send({ message, context: CONTEXT });
    expect(res.status).toBe(200);
    expect(res.body.card.title).toContain(title);
  });

  it('keeps a what-if plan for the next call and gives the forwardable texts', async () => {
    const changed = await request(app)
      .post('/api/v1/tools/what_if')
      .set(AUTH)
      .send({ args: { change: 'make it 350 guests' }, context: CONTEXT });
    expect(changed.body.event.guests).toBe(350);
    const kit = await request(app)
      .post('/api/v1/tools/event_kit')
      .set(AUTH)
      .send({ message: 'sponsor email', context: CONTEXT });
    expect(kit.body.reply).toMatch(/^Subject: /);
    const tasks = await request(app)
      .post('/api/v1/tools/tasks')
      .set(AUTH)
      .send({ context: CONTEXT });
    expect(tasks.body.reply).toContain('A reminder you can forward');
  });

  it('says when the Solo call had no plan, and still scores the trio', async () => {
    const res = await request(app).post('/api/v1/tools/arena').set(AUTH).send({ context: CONTEXT });
    expect(res.body.card).toMatchObject({ title: 'Solo vs Trio', tone: 'warn' });
    expect(res.body.card.lines[1]).toContain('did not return a plan');
  });

  it('asks which problem to rehearse when none is named', async () => {
    const res = await request(app)
      .post('/api/v1/tools/drill')
      .set(AUTH)
      .send({ message: 'hmm', context: CONTEXT });
    expect(res.body.reply).toContain('Which problem should we rehearse?');
  });
});

/** The real app with a Sarvam fake on the network; the gateway is not configured (offline). */
function voiceApp(transcript: string) {
  const fetchFn: typeof fetch = (input) => {
    const url = requestUrl(input);
    if (url.endsWith('/speech-to-text')) return Promise.resolve(Response.json({ transcript }));
    if (url.endsWith('/text-to-speech'))
      return Promise.resolve(Response.json({ audios: ['SUQz'] }));
    return Promise.resolve(new Response('', { status: 503 }));
  };
  const config = makeConfig({ SARVAM_API_KEY: 'sarvam-key-for-tests' });
  return buildApp(config, {
    fetch: fetchFn,
    now: () => START_MS,
    logger: collectLogs().logger,
    newRequestId: () => 'req-fixed-id',
    newNonce: () => TEST_NONCE,
  });
}

const RECORDING = { audio: 'T2dnUwACAAAAAAAAAAAAAA==', mime: 'audio/webm' };

describe('voice with Sarvam', () => {
  it('hears the question, answers it and reads the answer aloud', async () => {
    const res = await request(voiceApp('What can you do?'))
      .post('/api/assistant/voice')
      .send(RECORDING);
    expect(res.status).toBe(200);
    expect(voiceReplySchema.parse(res.body)).toMatchObject({
      transcript: 'What can you do?',
      audio: 'SUQz',
    });
  });

  it('says it heard nothing on a silent recording', async () => {
    const res = await request(voiceApp('')).post('/api/assistant/voice').send(RECORDING);
    expect(res.body).toMatchObject({
      transcript: '',
      reply: expect.stringContaining('could not hear'),
    });
  });

  it('reads any reply aloud on request', async () => {
    const res = await request(voiceApp('')).post('/api/assistant/speak').send({ text: 'Namaste' });
    expect(res.body).toEqual({ audio: 'SUQz' });
  });
});
