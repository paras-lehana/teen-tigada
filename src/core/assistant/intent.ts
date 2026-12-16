/**
 * The assistant's word reader: which tool a message asks for, and the event details in it, without a
 * model.
 *
 * Responsibility: when the model is unreachable, pick the tool from the words (English and
 * Hinglish) in a fixed order, most specific first, and pull the kind of event, date, guests, budget,
 * venue and start time out of one sentence by reading each clause with the what-if reader. Boundary:
 * pure and deterministic; `today` is passed in. The tools themselves compute every number.
 */
import type { AssistantTool, ShieldVerdict } from '../schemas/assistant.js';
import { EVENT_TYPES, type EventDetails, type EventType } from '../schemas/planner.js';
import { type NumberInput, screenNumbers, screenText } from '../tools/shield.js';
import { type PlanChange, parseChange } from '../tools/what-if/what-if.js';
import type { RouterArgs } from './router.js';

/** Tools tried in this order; the first whose words appear wins. */
const TOOL_WORDS: readonly (readonly [AssistantTool, RegExp])[] = [
  [
    'saved_plan',
    /\bplan id\b|\bsave (?:my |the |this )?plan\b|\b(?:continue|resume|send|open|shift|bhejo)\b.{0,30}\b(?:whatsapp|website|web ?site|phone|mobile)\b|\b(?:whatsapp|website|phone|mobile)\s+(?:pe|par|per)\b/,
  ],
  ['passport', /\bpassport\b|\bqr\b|\bverif(?:y|ied|ication)\b/],
  ['arena', /\bsolo\b|\barena\b|\bsingle (?:ai|agent|model)\b|\bvs\.? (?:the )?trio\b|\bone ai\b/],
  [
    'budget_risk',
    /\brisk\b|\bp50\b|\bp90\b|monte carlo|worst case|\boverrun\b|go over (?:the )?budget|kitna kharcha|stay (?:in|within|under) (?:the |our )?budget|\bover budget\b|\bwithin budget\b|\bafford\b|enough money/,
  ],
  [
    'reality_check',
    /\bholidays?\b|\bfestivals?\b|\bdiwali\b|\bholi\b|\beid\b|\bexams?\b|\bpermissions?\b|\bpolice\b|\bnoc\b|\blicen[cs]e\b|reality check|\bclash(?:es)?\b|\bchhutti\b|\btyohar\b|\bweather\b|\bforecast\b|\bmausam\b|\btemperatures?\b|\bthand\b|\bsardi\b|\bgarmi\b|\bkohra\b|\bfog(?:gy)?\b|\bheat ?wave\b|\bwill it (?:rain|be (?:cold|hot|foggy))\b|\bbaa?rish hogi\b|\bhow (?:cold|hot)\b/,
  ],
  [
    'event_kit',
    /\binvit(?:e|ation)s?\b|\bposters?\b|\bsponsors?\b|\bvolunteers?\b|\bregistration\b|event kit|\bnimantran\b/,
  ],
  ['tasks', /\btasks?\b|to-?do|\bdeadlines?\b|\bremind(?:er)?s?\b|\boverdue\b|\bwho does\b/],
  [
    'drill',
    /\bdrill\b|\bplan b\b|\blate\b|\brain(?:s|ing)?\b|\bbaa?rish\b|power cut|\blight (?:chali|gayi|gone)\b|no[- ]show|\bcancell?ed\b|\bprojector\b|\bmic\b|\bcrowd\b|\bsurge\b|food (?:is )?short|ran out of (?:food|water|drinks|juice)|running out\b|\bran out\b|khana kam|\bemergency\b|\bhungry\b|\bbhook\w*|\bnot ready\b|\bfaint\w*|\bstuck in traffic\b|abhi tak nahi aa\w*/,
  ],
  [
    'explain_rules',
    /\brules?\b|devil['’]?s advocate|\badvocate\b|\bmastermind\b|\bworkhorse\b|how (?:do|does) (?:you|it|the trio) check|\bguards?\b/,
  ],
];

/** Asking for a plan, or saying yes to one ("go ahead", "haan, kar do"). */
const PLAN_WORDS =
  /\bplan\b|\borgani[sz]e\b|\barrange\b|\bbana(?:o|na|do)?\b|\bkarna hai\b|\bthrow\b|\bhost\b|\byes\b|\bhaa?n\b|\bgo ahead\b|\bkar do\b|\bchalo\b/;
const WHAT_IF_WORDS =
  /\bwhat if\b|\bagar\b|\bchange\b|\bmove\b|\bshift\b|\binstead\b|\bmake it\b|\bextend\b|\bstretch\b|\bshorten\b|\blonger\b/;

/** Words for each kind of event; the first kind whose words appear wins. */
const EVENT_WORDS: Readonly<Record<EventType, RegExp>> = {
  college_fest: /\bcollege\b|\bfest\b|\btech ?fest\b|\bcultural\b|\buniversity\b/,
  workshop: /\bworkshop\b|\bbootcamp\b|\btraining\b|\bseminar\b/,
  birthday_party: /\bbirthday\b|\bbday\b|\bjanam ?din\b|\bjanmdin\b/,
  meetup: /\bmeetup\b|\bmeet-up\b|\bcommunity\b|\bnetworking\b|\bhackathon\b/,
  office_party: /\boffice\b|\bteam (?:party|outing|dinner)\b|\bcorporate\b/,
  family_function:
    /\bfamily\b|\bfunction\b|\bwedding\b|\bshaadi\b|\bpooja\b|\bpuja\b|\bmehndi\b|\banniversary\b/,
};

/**
 * Clause breaks: the what-if reader understands one change per clause. A comma before a digit is
 * part of an Indian figure ("2,00,000"), and "budget" starts a clause of its own.
 */
const CLAUSE_BREAK = /,(?!\d)|;|\n|\s(?:for|with|and|aur|on)\s|\s(?=budget\b)/i;

/** "for 300" with only the end of the sentence or a new clause after it: the guest count. */
const BARE_COUNT =
  /\bfor\s+(\d[\d,]*)(?=\s*$|\s*[,;.!?]|\s+(?:on|with|and|aur|at|in|budget|outdoors?|indoors?)\b)/;

/** What the word reader may lean on besides the words. */
export interface IntentContext {
  readonly today: string;
  readonly hasPlan: boolean;
  /** The event on screen, so "50 more guests" becomes a figure and "plan it" has a subject. */
  readonly event?: Pick<EventDetails, 'guests' | 'budget'>;
}

/**
 * The kind of event the words name, if any.
 * @example
 * eventTypeIn('plan a college fest for 300'); // 'college_fest'
 */
export function eventTypeIn(text: string): EventType | undefined {
  const lower = text.toLowerCase();
  return EVENT_TYPES.find((type) => EVENT_WORDS[type].test(lower));
}

/** Adds one change to the arguments unless a value of that kind is already there. */
function addChange(args: RouterArgs, change: PlanChange | undefined): RouterArgs {
  if (change === undefined) return args;
  switch (change.kind) {
    case 'guests':
      return { guests: change.guests, ...args };
    case 'budget':
      return { budget: change.budget, ...args };
    case 'date':
      return { date: change.date, ...args };
    case 'start':
      return { startTime: change.startTime, ...args };
    case 'venue':
      return { venue: change.venue, ...args };
    case 'several':
      return change.changes.reduce(addChange, args);
    case 'move_block':
    case 'end_block':
    case 'line':
      return args;
  }
}

/**
 * Event details read clause by clause; the first value of each kind wins, and a bare "for 300"
 * is the guest count when no clause named one.
 * @example
 * eventArgsFrom('College fest on 20 Feb for 300 people, budget 2 lakh', '2026-12-14');
 * // { eventType: 'college_fest', date: '2027-02-20', guests: 300, budget: 200000 }
 */
export function eventArgsFrom(text: string, today: string): RouterArgs {
  const eventType = eventTypeIn(text);
  let args: RouterArgs = eventType === undefined ? {} : { eventType };
  for (const clause of text.split(CLAUSE_BREAK)) {
    const piece = clause.trim();
    if (piece !== '') args = addChange(args, parseChange(piece, today));
  }
  const [, bare] = BARE_COUNT.exec(text.toLowerCase()) ?? [];
  if (bare === undefined) return args;
  return addChange(args, { kind: 'guests', guests: Number(bare.replaceAll(',', '')) });
}

/**
 * True when the words ask to plan an event rather than ask about one: plan words with a detail or
 * with an event already waiting on the form ("yes, plan it"), a detail for the waiting event
 * ("budget 50k"), or three details on their own.
 */
function wantsPlan(lower: string, args: RouterArgs, eventWaiting: boolean): boolean {
  const named = Object.keys(args).length;
  if (PLAN_WORDS.test(lower)) return named > 0 || eventWaiting;
  return eventWaiting ? named > 0 : named >= 3;
}

/**
 * The tool the words ask for, without a model. With a plan on screen, a bare change ("make it
 * 300", "50 more guests") reads as a what-if on that plan; before any plan, details go to the
 * form and a "what if" asks for the plan first.
 * @example
 * guessTool('what if it rains?', { today: '2026-12-14', hasPlan: true }); // 'drill'
 * guessTool('hi', { today: '2026-12-14', hasPlan: false }); // 'faq'
 */
export function guessTool(text: string, context: IntentContext): AssistantTool {
  const lower = text.toLowerCase();
  const named = TOOL_WORDS.find(([, words]) => words.test(lower));
  if (named !== undefined) return named[0];
  const newEvent = eventTypeIn(text) !== undefined;
  const asksWhatIf = !newEvent && WHAT_IF_WORDS.test(lower);
  const change = parseChange(text, context.today, context.event);
  if (context.hasPlan && !newEvent && (change !== undefined || asksWhatIf)) return 'what_if';
  const waiting = context.event !== undefined && !context.hasPlan;
  if (wantsPlan(lower, eventArgsFrom(text, context.today), waiting)) return 'plan_event';
  return asksWhatIf ? 'what_if' : 'faq';
}

/**
 * The shield's verdict on a whole message: its words first, then the guests, budget and date it
 * names, by the same number rules a plan meets.
 * @example
 * screenMessage('Plan a wedding for 5,000 guests on ₹500.', '2026-12-14').reasons[0]?.code; // 'impossible'
 */
export function screenMessage(text: string, today: string): ShieldVerdict {
  const words = screenText(text);
  if (!words.allowed) return words;
  const { guests, budget, date } = eventArgsFrom(text, today);
  const numbers: NumberInput = {
    ...(guests === undefined ? {} : { guests }),
    ...(budget === undefined ? {} : { budget }),
    ...(date === undefined ? {} : { date }),
  };
  return screenNumbers(numbers, today);
}
