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
  /** This reading lowercased: `Pg.Guest.l` reads `guest`. */
  readonly l: TermRef;
  /** This reading's S-form: `Pg.Room.s` reads `Rooms`. */
  readonly s: TermRef;
}

/** A term reading as its name; called, it reads as another form: `Pg.Guest('Alice')`. */
export interface TermHandle extends TermRef {
  (display: string): TermRef;
}

/** A handle for the glossary term `name`, as a hand-written or generated `Pg` module holds it. */
export function term(name: string): TermHandle {
  const handle = (display: string) => reading(name, display);
  return withReading(handle, name, name) as TermHandle;
}

export function isTerm(value: unknown): value is TermRef {
  return (
    (typeof value === 'object' || typeof value === 'function') && value !== null && TERM in value
  );
}

function reading(name: string, display: string): TermRef {
  return withReading({}, name, display) as TermRef;
}

function withReading<T extends object>(target: T, name: string, display: string): T {
  return Object.defineProperties(target, {
    [TERM]: { value: true },
    name: { value: name, configurable: true },
    display: { value: display },
    l: { get: () => reading(name, lForm(display)) },
    s: { get: () => reading(name, sForm(display)) },
    toString: { value: () => display },
  });
}
