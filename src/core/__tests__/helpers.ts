/**
 * Shared test inputs for the core suites.
 *
 * Responsibility: the pinned nonce every prompt test uses, a code-point builder so tests never
 * carry invisible characters in their source, and `must`, which unwraps a result or fails with
 * the error code. Boundary: test code only; nothing in the product imports this file.
 */
import type { Result } from '../result.js';

/** A valid nonce (16 lowercase hex characters, the shape the server draws). */
export const NONCE = '0123456789abcdef';

/**
 * A string from code points, so hidden characters are visible in the test source.
 * @example
 * cp(0x202e); // the right-to-left override
 */
export function cp(...codePoints: number[]): string {
  return String.fromCodePoint(...codePoints);
}

/** The value of an Ok result, or a thrown error naming the failure. */
export function must<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.internalHint ?? ''}`);
  return result.value;
}
