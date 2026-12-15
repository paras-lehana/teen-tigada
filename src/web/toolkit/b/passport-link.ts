/**
 * The plan passport in the browser: built from a finished run, turned into a verify link, packed
 * small enough for a QR code, read back from a link, and its id worked out.
 *
 * Responsibility: one PassportData per run (the verdict, the reviews and the fixes counted from the
 * team room's turns, the open problems, the models that wrote it, the day it ran); the verify link
 * in core's format; a packed form for the QR code (the same canonical JSON, deflated with the
 * browser's CompressionStream, base64url, after "#z."), because a full plan's link (about 3,000 to
 * 3,600 characters) is longer than any QR code holds; reading either form back through core's
 * size-capped, schema-checked decodePassport; and small hooks for the async parts.
 * Boundary: no markup; the passport's shape, id and checks are core's (tools/passport.ts), and
 * nothing is sent anywhere: the passport rides in the link's fragment.
 */
import { useEffect, useState } from 'react';
import { appError } from '../../../core/errors.js';
import { type Result, err } from '../../../core/result.js';
import { MAX_FIX_ROUNDS, MAX_REVIEW_ISSUES } from '../../../core/schemas/index.js';
import {
  MAX_PASSPORT_CHARS,
  MAX_PASSPORT_MODELS,
  type PassportData,
  decodePassport,
  encodePassport,
  planFingerprint,
} from '../../../core/tools/passport.js';
import { canonicalJson } from '../../../core/canonical-json.js';
import type { TrioResult } from '../../planner/orchestrate.js';
import type { Turn } from '../../planner/turns.js';
import { type PackedQr, QR_NOT_LOADED, qrDrawing } from './QrCode.js';

/** The verify page; the passport rides in the fragment, which browsers never send to a server. */
export const PASSPORT_PATH = '/passport';
/** Marks the packed form in the fragment: "#z." then deflated canonical JSON in base64url. */
const PACKED_MARK = 'z.';
const PACK_FORMAT = 'deflate-raw';
/** Fixes a passport may count: one full review per round (core's own cap). */
const MAX_FIXES_COUNTED = MAX_REVIEW_ISSUES * (MAX_FIX_ROUNDS + 1);
const TO_URL_SAFE: Readonly<Record<string, string>> = { '+': '-', '/': '_', '=': '' };
const FROM_URL_SAFE: Readonly<Record<string, string>> = { '-': '+', _: '/' };
const OLD_BROWSER_WORDS =
  'This browser cannot open a packed passport. Open the link in an up-to-date browser.';

/**
 * The passport of a finished run.
 * @example
 * passportFromRun(result, turns).rounds; // 2 after one fix round
 */
export function passportFromRun(result: TrioResult, turns: readonly Turn[]): PassportData {
  const { event, plan, review, today } = result;
  const reviews = turns.filter((turn) => turn.agent === 'advocate').length;
  const fixes = turns.reduce(
    (sum, turn) => sum + (turn.details.kind === 'plan' ? turn.details.fixed.length : 0),
    0,
  );
  const models = new Set(turns.flatMap((turn) => turn.provenance.model ?? []));
  return {
    v: 1,
    event,
    plan,
    verdict: review.verdict,
    // A finished plan was reviewed at least once, even when the transcript is not at hand.
    rounds: Math.min(Math.max(reviews, 1), MAX_FIX_ROUNDS + 1),
    resolved: Math.min(fixes, MAX_FIXES_COUNTED),
    open: review.issues.map((issue) => issue.message).slice(0, MAX_REVIEW_ISSUES),
    models: [...models].slice(0, MAX_PASSPORT_MODELS),
    issuedOn: today,
  };
}

/**
 * The verify link in core's format: the whole passport, readable by any copy of the page.
 * @example
 * verifyLink('https://teen-tigada.lehana.in', data); // 'https://teen-tigada.lehana.in/passport#eyJ…'
 */
export function verifyLink(origin: string, data: PassportData): string {
  return `${origin}${PASSPORT_PATH}#${encodePassport(data)}`;
}

function toBase64Url(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replace(/[+/=]/g, (char) => TO_URL_SAFE[char] ?? char);
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/[-_]/g, (char) => FROM_URL_SAFE[char] ?? char));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function canPack(): boolean {
  return 'CompressionStream' in globalThis && 'DecompressionStream' in globalThis;
}

/** Bytes through a (de)compression stream; undefined when the output passes `limit` bytes. */
async function squeeze(
  bytes: BufferSource,
  pair: ReadableWritablePair<Uint8Array, BufferSource>,
  limit: number,
): Promise<Uint8Array | undefined> {
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const reader = source.pipeThrough(pair).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(next.value);
  }
  const joined = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    joined.set(chunk, at);
    at += chunk.byteLength;
  }
  return joined;
}

/**
 * The packed verify link for the QR code on this page's origin; undefined in a browser without
 * CompressionStream.
 * @example
 * await packedLinkHere(data); // 'https://teen-tigada.lehana.in/passport#z.1VZbb…' (about 1,450 characters)
 */
export async function packedLinkHere(data: PassportData): Promise<string | undefined> {
  if (!canPack()) return undefined;
  const json = new TextEncoder().encode(canonicalJson(data));
  const packed = await squeeze(json, new CompressionStream(PACK_FORMAT), MAX_PASSPORT_CHARS);
  if (packed === undefined) return undefined;
  return `${window.location.origin}${PASSPORT_PATH}#${PACKED_MARK}${toBase64Url(packed)}`;
}

/**
 * The passport in a page's fragment, plain or packed; never throws.
 * @example
 * await readPassport(new URL(verifyLink(origin, data)).hash); // { ok: true, value: data }
 */
export async function readPassport(hash: string): Promise<Result<PassportData>> {
  const text = hash.trim().replace(/^#/, '');
  if (!text.startsWith(PACKED_MARK)) return decodePassport(text);
  if (!canPack()) return err(appError('UNAVAILABLE', OLD_BROWSER_WORDS));
  const packed = text.slice(PACKED_MARK.length);
  // decodePassport('') gives core's own words for a link that holds no passport.
  if (packed.length > MAX_PASSPORT_CHARS) return decodePassport('');
  try {
    const stream = new DecompressionStream(PACK_FORMAT);
    const json = await squeeze(fromBase64Url(packed), stream, MAX_PASSPORT_CHARS);
    return decodePassport(json === undefined ? '' : toBase64Url(json));
  } catch {
    // Not base64url, or not deflated data.
    return decodePassport('');
  }
}

/** `work(input)`'s answer for the current input once it arrives; undefined meanwhile. */
function useWorkedOut<I, O>(input: I | undefined, work: (input: I) => Promise<O>): O | undefined {
  const [found, setFound] = useState<{ readonly input: I; readonly output: O }>();
  useEffect(() => {
    if (input === undefined) return undefined;
    let current = true;
    void work(input).then((output) => {
      if (current) setFound({ input, output });
    });
    return () => {
      current = false;
    };
  }, [input, work]);
  return found !== undefined && found.input === input ? found.output : undefined;
}

/** Shown in place of the id where the browser has no SHA-256 (a page not served over HTTPS). */
export const ID_UNAVAILABLE = 'unavailable in this browser';

function idOrNote(data: PassportData): Promise<string> {
  return planFingerprint(data).catch(() => ID_UNAVAILABLE);
}

async function packedQr(data: PassportData): Promise<PackedQr> {
  const link = await packedLinkHere(data).catch(() => undefined);
  if (link === undefined) return { link, drawing: undefined };
  const drawing = await qrDrawing(link).catch(() => QR_NOT_LOADED);
  return { link, drawing };
}

/** The fingerprint of `data` ("FP-…"); undefined while it is worked out. */
export function usePlanId(data: PassportData | undefined): string | undefined {
  return useWorkedOut(data, idOrNote);
}

/** The packed link and its QR drawing; undefined while they are made. */
export function usePackedQr(data: PassportData): PackedQr | undefined {
  return useWorkedOut(data, packedQr);
}

/** The passport in `hash`, read and checked; undefined while it is read. */
export function useOpenedPassport(hash: string): Result<PassportData> | undefined {
  return useWorkedOut(hash, readPassport);
}
