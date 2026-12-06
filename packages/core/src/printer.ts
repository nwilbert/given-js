import { inspect } from 'node:util';
import { workerLocale } from './settings.ts';

// Symbol.for, since each test file imports its own copy of Core.
const FORMATTED = Symbol.for('given-js.formatted');
const LITERAL = Symbol.for('given-js.literal');

export interface Formatted {
  readonly [FORMATTED]: true;
  readonly value: unknown;
  readonly text: string;
  /** Kept so a row's value can be rendered the way this substitution rendered its own. */
  readonly format: Format<never>;
}

export interface Literal {
  readonly [LITERAL]: true;
  readonly value: unknown;
}

export type Format<T> =
  Intl.NumberFormatOptions | Intl.DateTimeFormatOptions | ((value: T) => string);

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
  if (value instanceof Date) {
    return formatter(dateFormats, format, Intl.DateTimeFormat).format(value);
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return formatter(numberFormats, format, Intl.NumberFormat).format(value);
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

// Building an Intl formatter costs far more than formatting with one, and a step runs per case.
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function formatter<F, O>(
  cache: Map<string, F>,
  options: O,
  Formatter: new (locale: string, options: O) => F,
): F {
  const locale = workerLocale();
  const key = `${locale}\n${JSON.stringify(options)}`;
  let found = cache.get(key);
  if (!found) {
    found = new Formatter(locale, options);
    cache.set(key, found);
  }
  return found;
}
