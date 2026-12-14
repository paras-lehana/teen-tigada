/**
 * Voice helpers: can this browser record, which format to record in, and the clip as base64.
 *
 * Responsibility: prefer Opus in WebM (small, what the speech service reads best), fall back to
 * whatever MediaRecorder supports, and name the result with one of core's voice formats; turn
 * the recorded Blob into base64 for the JSON request. Boundary: no recording state here
 * (use-recorder.ts) and no request (assistant-api.ts).
 */
import type { VoiceRequestInput } from '../../../core/schemas/index.js';

/** The longest question a person can record, in seconds (the server caps the base64 size). */
export const MAX_RECORDING_SECONDS = 40;

export type VoiceMime = VoiceRequestInput['mime'];

export interface VoiceClip {
  /** The recording, base64 (no data: prefix). */
  readonly audio: string;
  readonly mime: VoiceMime;
}

/** Recording formats to ask for, best first. */
const PREFERRED_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

/** Core's voice formats, by the start of a recorder's MIME type. */
const MIME_PREFIXES: readonly (readonly [string, VoiceMime])[] = [
  ['audio/webm', 'audio/webm'],
  ['audio/ogg', 'audio/ogg'],
  ['audio/mp4', 'audio/mp4'],
  ['audio/aac', 'audio/mp4'],
  ['audio/x-m4a', 'audio/mp4'],
  ['audio/wav', 'audio/wav'],
  ['audio/mpeg', 'audio/mpeg'],
];

/** Bytes per String.fromCharCode call, well under engines' argument limits. */
const BASE64_CHUNK = 0x8000;

/**
 * True when this browser can record from a microphone.
 * @example
 * voiceSupported(); // false in a browser without MediaRecorder
 */
export function voiceSupported(): boolean {
  return (
    typeof window.MediaRecorder === 'function' &&
    'mediaDevices' in navigator &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

/**
 * The best recording format this browser supports, or undefined to let it choose.
 * @example
 * pickRecordingType(); // 'audio/webm;codecs=opus' in Chrome
 */
export function pickRecordingType(): string | undefined {
  if (typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  return PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Core's name for a recorder's MIME type, or undefined for one the server does not take.
 * @example
 * schemaMime('audio/webm;codecs=opus'); // 'audio/webm'
 */
export function schemaMime(type: string): VoiceMime | undefined {
  const lower = type.toLowerCase();
  return MIME_PREFIXES.find(([prefix]) => lower.startsWith(prefix))?.[1];
}

/**
 * A Blob's bytes as base64.
 * @example
 * await blobToBase64(new Blob(['hi'])); // 'aGk='
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_CHUNK));
  }
  return btoa(binary);
}

/**
 * base64 back to bytes (a spoken reply).
 * @example
 * base64ToBytes('aGk=').length; // 2
 */
export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
