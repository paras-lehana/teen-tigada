/**
 * Tests for the event clock: now and next at every point of the event day (before the first
 * block, inside each block, at a block's edge, in a gap, after the last), on days before and
 * after the event, past midnight and out of order, and the two lines it writes. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { type LiveMoment, type TimedBlock, liveMoment, momentLines } from '../live/live-clock.js';

const DAY = '2026-12-14';
const SCHEDULE: readonly TimedBlock[] = [
  { start: '10:00', end: '10:30', title: 'Registration' },
  { start: '10:30', end: '12:30', title: 'Talks' },
  { start: '13:00', end: '14:00', title: 'Lunch' },
  { start: '14:00', end: '16:00', title: 'Prize giving' },
];

describe('liveMoment on the event day', () => {
  it.each([
    ['08:00', 'not_started', -1, 0],
    ['10:00', 'running', 0, 1],
    ['10:29', 'running', 0, 1],
    ['10:30', 'running', 1, 2],
    ['12:45', 'between', -1, 2],
    ['13:20', 'running', 2, 3],
    ['15:59', 'running', 3, -1],
    ['16:00', 'over', -1, -1],
    ['23:30', 'over', -1, -1],
  ] as const)('at %s the phase is %s, now %i, next %i', (clock, phase, current, next) => {
    expect(liveMoment(SCHEDULE, DAY, DAY, clock)).toEqual({
      day: 'today',
      daysAway: 0,
      phase,
      current,
      next,
    });
  });

  it('reads a block that runs past midnight and a schedule out of order', () => {
    const late = [
      { start: '22:00', end: '00:30', title: 'DJ night' },
      { start: '19:00', end: '22:00', title: 'Dinner' },
    ];
    expect(liveMoment(late, DAY, DAY, '23:15')).toMatchObject({ current: 0, next: -1 });
    expect(liveMoment(late, DAY, DAY, '18:00')).toMatchObject({ phase: 'not_started', next: 1 });
  });
});

describe('liveMoment on other days', () => {
  it('points at the first block before the day and at nothing after it', () => {
    expect(liveMoment(SCHEDULE, DAY, '2026-12-10', '13:20')).toEqual({
      day: 'before',
      daysAway: 4,
      phase: 'not_started',
      current: -1,
      next: 0,
    });
    expect(liveMoment(SCHEDULE, DAY, '2026-12-15', '09:00')).toEqual({
      day: 'after',
      daysAway: -1,
      phase: 'over',
      current: -1,
      next: -1,
    });
    expect(liveMoment([], DAY, '2026-12-10', '09:00').next).toBe(-1);
  });
});

describe('momentLines', () => {
  const at = (today: string, clock: string): LiveMoment => liveMoment(SCHEDULE, DAY, today, clock);
  it.each([
    [DAY, '13:20', 'Lunch, until 2:00 PM.', 'Prize giving at 2:00 PM.'],
    [DAY, '08:00', 'Nothing yet: the day starts at 10:00 AM.', 'Registration at 10:00 AM.'],
    [DAY, '12:45', 'A short break between two parts of the day.', 'Lunch at 1:00 PM.'],
    [DAY, '15:00', 'Prize giving, until 4:00 PM.', 'Nothing more is planned after this.'],
    [
      DAY,
      '17:00',
      'The day’s plan is over. Thank you for coming!',
      'Nothing more is planned after this.',
    ],
    [
      '2026-12-13',
      '17:00',
      'The event is on Mon, 14 Dec 2026, in 1 day.',
      'It starts with Registration at 10:00 AM.',
    ],
    [
      '2026-12-20',
      '17:00',
      'This event was on Mon, 14 Dec 2026.',
      'Nothing more is planned after this.',
    ],
  ])('on %s at %s says "%s" / "%s"', (today, clock, now, next) => {
    expect(momentLines(SCHEDULE, at(today, clock), DAY)).toEqual({ now, next });
  });

  it('says nothing more is planned for an empty day ahead', () => {
    expect(momentLines([], liveMoment([], DAY, '2026-12-13', '09:00'), DAY).next).toBe(
      'Nothing more is planned after this.',
    );
  });
});
