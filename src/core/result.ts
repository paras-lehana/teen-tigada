/**
 * Result: errors as values for every cross-module boundary.
 *
 * Responsibility: give core functions one typed way to report failure without throwing.
 * Boundary: core never throws for an expected failure; the server turns an `AppError` into an
 * HTTP status in one place (errors.ts holds the table).
 */
import type { AppError } from './errors.js';

/** Successful outcome carrying a value. */
export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

/** Failed outcome carrying a typed error. */
export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

/** Either a value or a typed error; the error side defaults to {@link AppError}. */
export type Result<T, E = AppError> = Ok<T> | Err<E>;

/**
 * Wraps a value in a successful result.
 * @example
 * ok(42); // { ok: true, value: 42 }
 */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

/**
 * Wraps an error in a failed result.
 * @example
 * err(appError('VALIDATION_FAILED')); // { ok: false, error: { code: 'VALIDATION_FAILED', … } }
 */
export function err<E>(error: E): Err<E> {
  return { ok: false, error };
}
