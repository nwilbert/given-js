import { inspect } from 'node:util';

// Symbol.for, since each test file imports its own copy of Core.
const FORMATTED = Symbol.for('given-js.formatted');
const LITERAL = Symbol.for('given-js.literal');

export interface Formatted {
  readonly [FORMATTED]: true;
  readonly value: unknown;
  readonly text: string;
  /** Kept so a row's value can be rendered the way this hole rendered its own. */
  readonly format: Format<never>;
}

export interface Literal {
  readonly [LITERAL]: true;
  readonly value: unknown;
}

export type Format<T> =
  Intl.NumberFormatOptions | Intl.DateTimeFormatOptions | ((value: T) => string);

let locale = process.env.GIVEN_LOCALE ?? 'en-US';

export function setLocale(next: string): void {
  locale = next;
}

/** One rendering for every value, so a report reads the same on every machine. */
export function printValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') {
    return String(value);
  }
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  return inspect(value, { colors: false, depth: 4, breakLength: Infinity, compact: true });
}

export function fmt<T extends number | bigint | Date>(value: T, format: Format<T>): Formatted {
  return {
    [FORMATTED]: true,
    value,
    text: formatWith(value, format),
    format,
  };
}

export function formatWith<T>(value: T, format: Format<T>): string {
  if (typeof format === 'function') return format(value);
  if (value instanceof Date) return new Intl.DateTimeFormat(locale, format).format(value);
  if (typeof value === 'number' || typeof value === 'bigint') {
    return new Intl.NumberFormat(locale, format).format(value);
  }
  return printValue(value);
}

export function literal(value: unknown): Literal {
  return { [LITERAL]: true, value };
}

export function isFormatted(value: unknown): value is Formatted {
  return typeof value === 'object' && value !== null && FORMATTED in value;
}

export function isLiteral(value: unknown): value is Literal {
  return typeof value === 'object' && value !== null && LITERAL in value;
}
