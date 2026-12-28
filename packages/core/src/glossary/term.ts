import type { LoggedReading } from '../capture.ts';
import { GivenError } from '../errors.ts';
import { printValue } from '../printer.ts';
import { shared } from '../shared.ts';
import { captureCallSite } from '../source/call-site.ts';
import { lForm, sForm } from './text.ts';

// Symbol.for, since each test file imports its own copy of Core.
const TERM = Symbol.for('given-js.term');

/** A glossary term as one step reads it. */
export interface TermRef {
  readonly [TERM]: true;
  /** The term's name as the glossary writes it. */
  readonly name: string;
  /** How this reference reads. */
  readonly display: string;
  /** This reading lowercased: `Guest.l` reads `guest`. */
  readonly l: TermRef;
  /** This reading's S-form: `Room.s` reads `Rooms`. */
  readonly s: TermRef;
  /** How this reference reads, which a scenario title's template literal takes. */
  toString(): string;
}

/** A term as its handle reads; called, it reads as another form: `terms.guest('Alice')`. */
export interface TermHandle extends TermRef {
  (display: string): TermRef;
}

/** A handle for the glossary term `name`, which reads as `display`: its name, unless given. */
export function term(name: string, display = name): TermHandle {
  const handle = (other: string) => reading(name, other);
  return withReading(handle, name, display) as TermHandle;
}

export function isTerm(value: unknown): value is TermRef {
  return (
    (typeof value === 'object' || typeof value === 'function') && value !== null && TERM in value
  );
}

/** The handles turned into text since the last call, the latest last, for a title that names them. */
export function takeReadings(): LoggedReading[] {
  return readings().splice(0);
}

function reading(name: string, display: string): TermRef {
  return withReading({}, name, display) as TermRef;
}

function withReading<T extends object>(target: T, name: string, display: string): T {
  // Types hold it to a string, and JavaScript to nothing.
  if (typeof display !== 'string') {
    throw new GivenError(`the term '${name}' reads as a string; got ${printValue(display)}.`);
  }
  return Object.defineProperties(target, {
    [TERM]: { value: true },
    name: { value: name, configurable: true },
    display: { value: display },
    l: { get: () => reading(name, lForm(display)) },
    s: { get: () => reading(name, sForm(display)) },
    toString: {
      value: function toString() {
        const taken = readings();
        // Past String(…) too, a frame without a place of its own.
        taken.push({ name, display, site: captureCallSite(toString, 2) });
        if (taken.length > KEPT) taken.shift();
        return display;
      },
    },
  });
}

// More than a title names, so that a suite turning handles into text all along keeps no more.
const KEPT = 32;

function readings(): LoggedReading[] {
  return shared('given-js.term-readings', () => []);
}
