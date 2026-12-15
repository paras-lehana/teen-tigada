/**
 * Guest reports: the kinds of problem a guest can report, and reading one out of a message.
 *
 * Responsibility: the fixed list of report kinds with the words a chip and the organiser's feed
 * show, and `reportKindIn`, which reads English or Hinglish ("the dustbin is full", "washroom
 * ganda hai", "paani khatam", "too loud", "chair toota") into a kind. A question about a place
 * ("where is the washroom?") is not a report: each kind needs a word that says something is wrong.
 * Boundary: data and reading only; the server files reports and the pages show them.
 */
import { sanitizeUserText } from '../text.js';

/** What a guest can send: the problems on the chips, or any other message (a suggestion, a request). */
export const REPORT_KINDS = [
  'dustbin',
  'washroom',
  'supplies',
  'noise',
  'broken',
  'other',
  'message',
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** How each kind reads on a chip and in the organiser's feed. */
export const REPORT_KIND_LABELS: Readonly<Record<ReportKind, string>> = {
  dustbin: 'Dustbin full',
  washroom: 'Washroom needs cleaning',
  supplies: 'Water or food ran out',
  noise: 'Too loud',
  broken: 'Something broken',
  other: 'Other problem',
  message: 'Message',
};

/** A message is read only up to this many characters (a report is a sentence or two). */
const MAX_REPORT_READ_CHARS = 400;

const BIN_WORD = /\b(?:dust\s*bins?|bins?|garbage|trash|rubbish|waste|kachra|kooda|kuda)\b/;
const FULL_WORD =
  /\b(?:full|overflow\w*|bhar\w*|smell\w*|stink\w*|lying|everywhere|not\s+emptied|pada|padi)\b/;
const WASHROOM_WORD = /\b(?:wash\s*rooms?|toilets?|bath\s*rooms?|rest\s*rooms?|loo|urinals?)\b/;
const DIRTY_WORD =
  /\b(?:dirty|clean\w*|smell\w*|stink\w*|blocked|clogged|flooded|wet|no\s+water|ganda|gandi|safai|paani\s+nahi\w*)\b/;
const SUPPLY_WORD =
  /\b(?:water|paani|pani|food|khana|khaana|snacks?|tea|chai|coffee|plates?|cups?|glass\w*|drinks?)\b/;
const GONE_WORD =
  /\b(?:ran\s+out|run(?:ning)?\s+out|finished|over|empty|khatam|khatm|nahi\s+hai|not\s+enough|no\s+more|gone)\b/;
const NOISE_WORD =
  /\b(?:too\s+loud|very\s+loud|loud|noise|noisy|volume|shor|awaaz\s+(?:zyada|tez)|deafening)\b/;
const BROKEN_WORD =
  /\b(?:broken|broke|not\s+working|stopped\s+working|leak\w*|spill\w*|fused|damaged|toota|tooti|toote|tuta|tuti|tute|kharab|kharaab)\b/;
const OTHER_WORD =
  /(?<!\bno\s)\b(?:problem|issue|complain\w*|dikkat|pareshani|help\s+needed|unsafe)\b/;
/** A suggestion or a request to the organisers: "let's play musical chairs", "please start the DJ". */
const SUGGESTION_WORD =
  /\b(?:should|shall\s+we|let[’']?s|suggest\w*|idea|request|please\s+(?:play|add|start|give|bring|arrange|announce|put)|wants?\s+to\s+(?:play|dance|sing)|khel\w*|bajao|chalao|karwa\w*|karao|chahiye)\b/;
/** A message that opens with "when" or "what time" asks about the day; it reports nothing. */
const QUESTION_START = /^(?:when|what\s+time|at\s+what\s+time|kab|kitne\s+baje)\b/;

/** Each kind and its test, checked in this order (the most specific first). */
const KIND_TESTS: readonly (readonly [ReportKind, (text: string) => boolean])[] = [
  ['washroom', (text) => WASHROOM_WORD.test(text) && DIRTY_WORD.test(text)],
  ['dustbin', (text) => BIN_WORD.test(text) && FULL_WORD.test(text)],
  ['supplies', (text) => SUPPLY_WORD.test(text) && GONE_WORD.test(text)],
  ['noise', (text) => NOISE_WORD.test(text)],
  ['broken', (text) => BROKEN_WORD.test(text)],
  ['other', (text) => OTHER_WORD.test(text)],
  ['message', (text) => SUGGESTION_WORD.test(text) && !text.trim().endsWith('?')],
];

/**
 * The kind of problem or message a guest sends to the organisers; undefined for a question or a
 * thanks (those are answered, not filed).
 * @example
 * reportKindIn("we should play musical chairs"); // 'message'
 * reportKindIn('The dustbin near gate 2 is full'); // 'dustbin'
 * reportKindIn('washroom bahut ganda hai'); // 'washroom'
 * reportKindIn('When is lunch?'); // undefined
 */
export function reportKindIn(text: string): ReportKind | undefined {
  const clean = sanitizeUserText(text, MAX_REPORT_READ_CHARS).toLowerCase();
  if (QUESTION_START.test(clean)) return undefined;
  return KIND_TESTS.find(([, test]) => test(clean))?.[0];
}
