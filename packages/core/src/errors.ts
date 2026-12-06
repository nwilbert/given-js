import { ok } from 'node:assert';

// Symbol.for, since a module the reporter imports throws from its own copy of Core.
const BRAND = Symbol.for('given-js.error');

/** A broken invariant of Given.js itself, never a suite's mistake: Python's `assert`. */
export function invariant(condition: unknown, message: string): asserts condition {
  ok(condition, message);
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
