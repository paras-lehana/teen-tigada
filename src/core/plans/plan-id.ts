/**
 * Plan IDs: the short code a saved plan is opened by, on the website and on WhatsApp.
 *
 * Responsibility: write an id ("TT-7K4M-92QX": eight characters that cannot be mistaken for each
 * other, so it can be read out or typed), find one in whatever a person wrote (any case, with or
 * without the dashes, inside a link), say what else the message asks, and build the two ways on:
 * the website link and the WhatsApp message. Boundary: pure; randomness is passed in and the
 * plans themselves are src/server/plans'.
 */
import { SITE_URL } from '../product.js';

/** The first line of a "Continue on WhatsApp" message: the assistant is asked by name. */
const ASSISTANT_OPENS = 'Trishund, open plan';

/** No 0/O, 1/I/L or U: nothing here looks like something else on a poster or in a chat. */
const ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const ID_CHARS = 8;
const HALF = ID_CHARS / 2;
/** The address parameter a plan link carries. */
export const PLAN_PARAM = 'plan';
/** How an id is shown before anyone has one, and in error words. */
export const EXAMPLE_PLAN_ID = 'TT-7K4M-92QX';

const GROUP = '[2-9A-HJKMNP-TV-Z]{4}';
export const PLAN_ID_PATTERN = new RegExp(`^TT-${GROUP}-${GROUP}$`);
const ID_IN_TEXT = new RegExp(`\\bTT[\\s-]?(${GROUP})[\\s-]?(${GROUP})\\b`, 'i');
const HAS_DIGIT = /\d/;

/**
 * A fresh id from random bytes; one that came out without a digit is refused (undefined), so that
 * two ordinary four-letter words are never read as an id.
 * @example
 * planIdFrom(randomBytes(8)); // 'TT-7K4M-92QX'
 */
export function planIdFrom(bytes: Uint8Array): string | undefined {
  const chars = Array.from(
    bytes.slice(0, ID_CHARS),
    (byte) => ID_ALPHABET[byte % ID_ALPHABET.length] ?? '',
  ).join('');
  if (chars.length < ID_CHARS || !HAS_DIGIT.test(chars)) return undefined;
  return `TT-${chars.slice(0, HALF)}-${chars.slice(HALF)}`;
}

/**
 * The first plan id in a text, written the standard way.
 * @example
 * planIdIn('continue tt 7k4m 92qx please'); // 'TT-7K4M-92QX'
 * planIdIn('TT roadsters'); // undefined
 */
export function planIdIn(text: string): string | undefined {
  const [, first = '', second = ''] = ID_IN_TEXT.exec(text) ?? [];
  if (first === '' || !HAS_DIGIT.test(first + second)) return undefined;
  return `TT-${first}-${second}`.toUpperCase();
}

/** Words that only say "open this plan", in English and Hinglish. */
const OPENING_WORDS =
  /\b(?:please|pls|open|load|show|continue|resume|use|get|my|the|this|our|plan|id|with|on|in|from|here|website|whatsapp|trishund|ai|tigada|kholo|khol|karo|kar|do|dikhao|wala|and|then|ok|hey|hi)\b/gi;
const LINK = /https?:\/\/\S+/gi;

/**
 * What a message with an id asks besides opening the plan: "TT-… 50 more guests" asks for fifty
 * guests. Only the line with the id counts, because a forwarded plan has a summary under it.
 * @example
 * requestBeside('Trishund, open plan TT-7K4M-92QX'); // ''
 * requestBeside('TT-7K4M-92QX what if it rains?'); // 'what if it rains?'
 */
export function requestBeside(text: string): string {
  const line = text.split('\n').find((part) => planIdIn(part) !== undefined) ?? '';
  const rest = line
    .replace(LINK, ' ')
    .replace(ID_IN_TEXT, ' ')
    .replace(/^[\s,:;.\-–—]+|[\s,:;\-–—]+$/g, '');
  const asks = rest
    .replace(OPENING_WORDS, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return asks === '' ? '' : rest;
}

/**
 * The link that opens a saved plan on the website.
 * @example
 * planLink('TT-7K4M-92QX'); // 'https://trishund.in/?plan=TT-7K4M-92QX'
 */
export function planLink(id: string, site: string = SITE_URL): string {
  return `${site}/?${PLAN_PARAM}=${id}`;
}

/**
 * The message "Continue on WhatsApp" fills in: the first line opens the plan for Trishund, the rest
 * tells people what it is and opens it on the website.
 * @example
 * continueMessage('TT-7K4M-92QX', 'College fest, Thu, 28 Jan 2027'); // 'Trishund, open plan TT-7K4M-92QX\n…'
 */
export function continueMessage(id: string, title: string, site: string = SITE_URL): string {
  return [`${ASSISTANT_OPENS} ${id}`, title, `On the website: ${planLink(id, site)}`].join('\n');
}
