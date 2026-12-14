/**
 * Tests for the guest chat's offline helper: a block found by its name or a meal word, the end,
 * now, next, the start, the date, a question it cannot answer, a reported problem, and the day
 * ahead or over; every time comes from the facts. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { offlineGuestAnswer } from '../live/guest-answer.js';
import type { GuestFacts } from '../live/guest-facts.js';
import type { GuestClock } from '../live/guest-prompt.js';
import { liveMoment } from '../live/live-clock.js';

const DAY = '2026-12-14';
const FACTS: GuestFacts = {
  kind: 'college_fest',
  name: 'Techno Utsav',
  date: DAY,
  venue: 'outdoor',
  start: '10:00',
  schedule: [
    { start: '10:00', end: '10:30', title: 'Registration' },
    { start: '10:30', end: '12:30', title: 'Opening ceremony' },
    { start: '13:00', end: '14:00', title: 'Lunch break' },
    { start: '14:00', end: '16:00', title: 'Prize giving' },
  ],
};

function at(today: string, clock: string): GuestClock {
  return { today, clock, moment: liveMoment(FACTS.schedule, DAY, today, clock) };
}

describe('offlineGuestAnswer', () => {
  it.each([
    ['When is lunch?', 'Lunch break: 1:00 PM to 2:00 PM.'],
    ['khana kab milega?', 'Lunch break: 1:00 PM to 2:00 PM.'],
    ['When is the prize giving?', 'Prize giving: 2:00 PM to 4:00 PM.'],
    ['When does it end?', 'The day ends at 4:00 PM, after Prize giving.'],
    ['What is next?', 'Next: Lunch break at 1:00 PM.'],
    ['What is happening right now?', 'Now: Opening ceremony, until 12:30 PM.'],
    ['When does it start?', 'It starts at 10:00 AM.'],
    ['Which day is the event?', 'The event is on Mon, 14 Dec 2026.'],
    [
      'Where can I park?',
      'I only know the day’s timings from the plan. Please ask a volunteer at the venue for that.',
    ],
  ])('answers "%s" on the day', (message, reply) => {
    expect(offlineGuestAnswer(FACTS, at(DAY, '11:00'), message)).toEqual({ reply });
  });

  it('says what it knows, and what is on now, when no rule reads the message', () => {
    expect(offlineGuestAnswer(FACTS, at(DAY, '11:00'), 'Hello!').reply).toBe(
      'I can tell you the day’s timings: what is on now, what is next, when lunch is and when it ends. For anything else, please ask a volunteer at the venue. Now: Opening ceremony, until 12:30 PM.',
    );
  });

  it('reads a message with no words as a plain hello', () => {
    expect(offlineGuestAnswer(FACTS, at(DAY, '11:00'), '???').reply).toMatch(/^I can tell you/);
  });

  it('hands a reported problem back to be filed', () => {
    expect(offlineGuestAnswer(FACTS, at(DAY, '11:00'), 'The dustbin is full')).toEqual({
      reply: 'Thank you for telling us. The organisers have been told.',
      report: 'dustbin',
    });
  });

  it('speaks of the day ahead or over on other days', () => {
    expect(offlineGuestAnswer(FACTS, at('2026-12-12', '11:00'), 'What is on now?').reply).toBe(
      'Now: The event is on Mon, 14 Dec 2026, in 2 days.',
    );
    expect(offlineGuestAnswer(FACTS, at('2026-12-15', '11:00'), 'what next').reply).toBe(
      'Next: Nothing more is planned after this.',
    );
  });

  it('finds a meal block when no title names the meal word', () => {
    const tea = {
      ...FACTS,
      schedule: [{ start: '16:00', end: '16:30', title: 'Chai and snacks' }],
    };
    expect(offlineGuestAnswer(tea, at(DAY, '11:00'), 'When is food?').reply).toBe(
      'Chai and snacks: 4:00 PM to 4:30 PM.',
    );
  });
});
