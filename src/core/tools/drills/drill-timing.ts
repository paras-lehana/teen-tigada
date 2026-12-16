/**
 * Plan B drills that cost time: a late speaker, late guests, a dead projector and a power cut.
 *
 * Responsibility: for each, the block it hits, the knock-on effects (the Devil's Advocate's
 * cascade), a three-step recovery (the Workhorse's), the new schedule, any money moved out of
 * contingency (never below its 5% floor), and three short messages for volunteers, a vendor and
 * guests. Every figure comes from the plan itself: its times, its budget lines, its contingency.
 * A late chief guest or CEO is named as typed ("the chief guest"), not as the block's owner.
 * Boundary: pure; drills.ts re-checks the new plan with the rules.
 */
import { countOf } from '../../format.js';
import {
  type DrillCase,
  type DrillContext,
  at,
  blockAt,
  blockIndex,
  endLine,
  mainIndex,
  mealNotice,
  personWords,
} from './drill-context.js';
import { spareFor } from './drill-money.js';
import { recoverBlock } from './drill-recover.js';
import { pushFrom } from '../schedule-ops.js';

/** Blocks a named person runs: the first one is who a "speaker is late" drill waits for. */
const SPEAKER_PATTERN =
  /speaker|talk|session|keynote|address|inaugura|priest|puja|ceremony|band|\bdj\b|perform|entertain|emcee|judge|chief guest/i;
/** Arrival blocks (welcome, registration, snacks): late guests miss the first block after them. */
const ARRIVAL_PATTERN = /arriv|welcome|registration|reception|gates?\s+open|check-?in|entry/i;
/** Blocks that need the screen. */
const SCREEN_PATTERN = /session|talk|presentation|keynote|slides|award|inaugura|address|speaker/i;
/** After this minute (6 PM) a venue without power is also dark. */
const DUSK_MINUTE = 18 * 60;

/**
 * The speaker (or the first named performer) is late.
 * @example
 * speakerLate(context).recovery[1]; // 'Start "First session" at 11:15 AM, 30 minutes late, …'
 */
export function speakerLate(context: DrillContext): DrillCase {
  const index = blockIndex(context.spans, SPEAKER_PATTERN);
  const block = blockAt(context.spans, index);
  const fix = recoverBlock(context, index);
  const late = countOf(context.delay, 'minute');
  const who = context.who ?? personWords(block.owner);
  const starts = fix.spans.find((span) => span.title === block.title) ?? block;
  return {
    title: `Plan B: ${who} is ${late} late`,
    cascade: [
      `"${block.title}" cannot start at ${at(block.from)} without ${who}.`,
      fix.effect,
      'Guests left waiting with nothing happening start to drift away.',
    ],
    recovery: [
      `Call ${who} now for a real arrival time, and ask the host to fill the first minutes.`,
      fix.step,
      'Tell guests the new time and keep water and snacks going while they wait.',
    ],
    spans: fix.spans,
    moves: [],
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: ${who} is about ${late} late. ${fix.step} Keep guests seated and keep water going.`,
      },
      mealNotice(context, fix.spans, `${who} is running about ${late} late`),
      {
        to: 'Guests',
        text: `Small change: "${block.title}" now starts at ${at(starts.from)}. Thank you for waiting!`,
      },
    ],
  };
}

/**
 * The guests themselves are late (traffic, rain on the way, a late invite): the programme waits for
 * them. The welcome stays open and the first real block starts late or moves back; nothing can run
 * first, because the people it is for are not there.
 * @example
 * guestsLate(context).title; // 'Plan B: guests are 30 minutes late'
 */
export function guestsLate(context: DrillContext): DrillCase {
  const first = context.spans.findIndex((span) => !ARRIVAL_PATTERN.test(span.title));
  const index = Math.max(0, first);
  const block = blockAt(context.spans, index);
  const fix = recoverBlock(context, index, 'none');
  const late = countOf(context.delay, 'minute');
  const starts = fix.spans.find((span) => span.title === block.title) ?? block;
  return {
    title: `Plan B: guests are ${late} late`,
    cascade: [
      `Most guests will miss the start of "${block.title}" at ${at(block.from)}.`,
      fix.effect,
      'Starting to a half-empty room flattens the whole event.',
    ],
    recovery: [
      'Keep the welcome going for those already here: music, snacks and water.',
      fix.step,
      'Send guests one short message with the new time and the venue pin.',
    ],
    spans: fix.spans,
    moves: [],
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: guests are running about ${late} late. ${fix.step} Keep the welcome table busy.`,
      },
      mealNotice(context, fix.spans, `guests are running about ${late} late`),
      {
        to: 'Guests',
        text: `No rush: "${block.title}" now starts at ${at(starts.from)}. Travel safe, see you soon!`,
      },
    ],
  };
}

/**
 * The projector or screen stops working.
 * @example
 * projectorDown(context).cascade[0]; // '"First session" at 10:45 AM cannot show slides or videos.'
 */
export function projectorDown(context: DrillContext): DrillCase {
  const index = blockIndex(context.spans, SCREEN_PATTERN);
  const block = blockAt(context.spans, index);
  const fix = recoverBlock(context, index);
  const later = context.spans
    .slice(index + 1)
    .filter((span) => SCREEN_PATTERN.test(`${span.title} ${span.owner}`)).length;
  const starts = fix.spans.find((span) => span.title === block.title) ?? block;
  return {
    title: `Plan B: the projector stops during "${block.title}"`,
    cascade: [
      `"${block.title}" at ${at(block.from)} cannot show slides or videos.`,
      fix.effect,
      later > 0
        ? `${countOf(later, 'later block')} also ${later === 1 ? 'needs' : 'need'} the screen.`
        : 'People at the back cannot follow without the screen.',
    ],
    recovery: [
      'Try a second laptop, another HDMI cable or a TV; share the slides as a PDF on the group meanwhile.',
      fix.step,
      'Keep one volunteer at the screen and the sound desk for the rest of the day.',
    ],
    spans: fix.spans,
    moves: [],
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: the projector is down. Bring a spare laptop, HDMI cable or TV to the stage. ${fix.step}`,
      },
      {
        to: 'Venue or AV vendor',
        text: `The projector stopped working during "${block.title}". Please send a technician or a spare projector now.`,
      },
      {
        to: 'Guests',
        text: `Short pause while we fix the screen. "${block.title}" continues at ${at(starts.from)}.`,
      },
    ],
  };
}

/**
 * The power goes out during the main block.
 * @example
 * powerCut(context).moves[1]?.category; // 'logistics'
 */
export function powerCut(context: DrillContext): DrillCase {
  const index = mainIndex(context.spans);
  const block = blockAt(context.spans, index);
  const spans = pushFrom(context.spans, index, context.delay, context.limit);
  const restart = blockAt(spans, index).from;
  const spare = spareFor(context, 'logistics', 'generator or inverter hire and fuel');
  const late = countOf(context.delay, 'minute');
  const dark = context.spans.some((span) => span.to > DUSK_MINUTE);
  return {
    title: `Plan B: a ${context.delay}-minute power cut`,
    cascade: [
      `Sound, lights and fans stop during "${block.title}" at ${at(block.from)}.`,
      endLine(context, spans),
      dark
        ? 'After dark the venue has no light: keep exits clear and phone torches ready.'
        : 'Food warmers and fridges stop; keep cooked food covered and serve it soon.',
    ],
    recovery: [
      'Switch to the generator or inverter; with none, pause and open doors and windows for light and air.',
      `Restart "${block.title}" at ${at(restart)}; later blocks move back by ${late}.`,
      `Test the mic and lights before restarting; if the cut lasts, ${spare.words}.`,
    ],
    spans,
    moves: spare.moves,
    guests: context.event.guests,
    messages: [
      {
        to: 'Volunteers',
        text: `Plan B: power cut. Switch on the generator or inverter, keep exits clear and keep guests calm. "${block.title}" restarts at ${at(restart)}.`,
      },
      {
        to: 'Sound and light vendor',
        text: `Power is out at the venue. Please bring the generator or a backup supply and have the sound ready by ${at(restart)}.`,
      },
      {
        to: 'Guests',
        text: `Short break: there is a power cut. We restart at ${at(restart)}. Please stay seated and keep the exits clear.`,
      },
    ],
  };
}
