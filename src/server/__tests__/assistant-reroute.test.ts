/**
 * Code has the last word over the model's tool choice and wording (the testers' round, 16 Dec).
 *
 * Responsibility: with a scripted model on the real `buildApp`, a problem on the day sent to What if
 * still runs Plan B, a change the model reworded wrongly ("raise the budget by 18k" for "cut the
 * budget to 18k") is read from the person's own words, both of its parts applied, and the model's
 * "I have updated your plan" never reaches the person when nothing changed (the owner's New Year
 * sentence): code writes the reply. Boundary: HTTP.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { INDIA_TIME_ZONE, addDaysIso, localDate } from '../../core/dates.js';
import { workhorseOffline } from '../../core/planner/offline.js';
import { assistantReplySchema } from '../../core/schemas/assistant.js';
import { eventDetailsSchema } from '../../core/schemas/planner.js';
import { AI_ENV, START_MS, completion, makeApp } from './helpers.js';

const TODAY = localDate(START_MS, INDIA_TIME_ZONE);
const EVENT = eventDetailsSchema.parse({
  eventType: 'birthday_party',
  date: addDaysIso(TODAY, 60),
  budget: 25_000,
  guests: 40,
  venue: 'indoor',
});
const PLAN = workhorseOffline(EVENT, TODAY);

/** The chat's answer when the model picks What if with this rewording of the message. */
async function whatIfChosen(
  message: string,
  change: string,
  context = { event: EVENT, plan: PLAN },
  reply = 'Here is what that change does.',
) {
  const routed = { reply, tool: 'what_if', args: { change } };
  const { app } = makeApp({ env: AI_ENV, script: () => completion(JSON.stringify(routed)) });
  const res = await request(app).post('/api/assistant/chat').send({ message, context });
  return assistantReplySchema.parse(res.body);
}

describe('code over the model', () => {
  it('runs Plan B when What if was picked for a problem on the day', async () => {
    const text = 'Entertainment and games are cancled';
    const body = await whatIfChosen(text, text);
    expect(body).toMatchObject({
      tool: 'drill',
      reply: 'Here is a Plan B for that. Your plan stays as it is unless you apply it.',
    });
    expect(body.card?.title).toMatch(/does not turn up/);
  });

  it('reads the change from the words, not from a wrong rewording', async () => {
    const message = 'cut the budget to 18k and 30 more guests are coming';
    const body = await whatIfChosen(message, 'increase the budget by 18k');
    expect(body).toMatchObject({
      tool: 'what_if',
      action: {
        type: 'apply_change',
        change: {
          kind: 'several',
          changes: [
            { kind: 'budget', budget: 18_000 },
            { kind: 'guests', guests: 70 },
          ],
        },
      },
    });
    expect(body.reply).toBe('Here is what that change does to your plan.');
  });

  it('never repeats the model’s claim of a change that was not made', async () => {
    const said =
      'Place the main LED wall and audio mixing console in the open lawn with no canopy, and serve only chilled shakes and ice-cream 9:00 PM.';
    const event = eventDetailsSchema.parse({
      eventType: 'office_party',
      date: '2027-01-01',
      budget: 150_000,
      guests: 80,
      venue: 'outdoor',
      startTime: '19:00',
    });
    const claim = 'I have updated your plan to place the LED wall and added the chilled shakes.';
    const body = await whatIfChosen(
      said,
      said,
      { event, plan: workhorseOffline(event, TODAY) },
      claim,
    );
    expect(body.reply).toMatch(/^Nothing in the plan changed\. The event is already outdoors\./);
    expect(body.reply).not.toMatch(/added|updated|done/i);
    expect(body.card).toMatchObject({ title: 'Nothing changed', tone: 'warn' });
    expect(body.card?.lines.join(' ')).toContain('Add a hot counter');
    expect(body.action).toEqual({ type: 'open_tool', tool: 'what_if' });
  });
});
