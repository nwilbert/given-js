import { ok } from 'node:assert';

// Symbol.for, since a module the reporter imports throws from its own copy of Core.
const BRAND = Symbol.for('given-js.error');

/** A broken invariant of Given.js itself, never a suite's mistake: Python's `assert`. */
export function invariant(condition: unknown, message: string): asserts condition {
  ok(condition, message);
}

/**
 * A message as printed where nothing else names Given.js: its errors' messages leave the name to
 * the error's type, as pytest-given's do, and a log line or the terminal has none.
 */
export function prefixed(message: string): string {
  return `Given.js: ${message}`;
}

/** A thrown value's message, whatever was thrown. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether a worker's error, serialized and so no GivenError instance any more, is Given.js's refusal. */
export function isRefusal(error: { name?: string }): boolean {
  return error.name === 'GivenError';
}

/** A mistake in how a suite uses Given.js: the run fails and no report is written. */
export class GivenError extends Error {
  override name = 'GivenError';
  readonly [BRAND] = true;

  /** Any copy's GivenError is one; a subclass is checked as usual. */
  static override [Symbol.hasInstance](value: unknown): boolean {
    if (this !== GivenError) return Function.prototype[Symbol.hasInstance].call(this, value);
    return typeof value === 'object' && value !== null && BRAND in value;
  }
}
