import { afterEach, describe, expect, test } from 'vitest';
import { fmt, formatWith, isFormatted, isLiteral, literal, printValue } from '../src/printer.ts';
import { configure } from '../src/settings.ts';

describe('printValue', () => {
  test.for([
    ['a b', 'a b'],
    [2, '2'],
    [10n, '10'],
    [true, 'true'],
    [null, 'null'],
    [undefined, 'undefined'],
    [new Date('2026-01-02T03:04:05Z'), '2026-01-02T03:04:05.000Z'],
    [{ a: 1, b: [1, 2] }, '{ a: 1, b: [ 1, 2 ] }'],
  ] as const)('prints %o as %s', ([value, printed]) => {
    expect(printValue(value)).toBe(printed);
  });

  test('renders awkward values without throwing', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    for (const value of [cyclic, Symbol('s'), () => 1, -0, NaN, new Map([[1, 2]])]) {
      expect(printValue(value)).not.toBe('');
    }
  });
});

describe('fmt', () => {
  afterEach(() => {
    configure({});
  });

  test('uses the locale the adapter configured, en-US by default', () => {
    expect(fmt(1234.5, {}).text).toBe('1,234.5');
    configure({ locale: 'de-DE' });
    expect(fmt(1234.5, {}).text).toBe('1.234,5');
  });

  test('formats a number with Intl options', () => {
    expect(fmt(2, { minimumFractionDigits: 2 }).text).toBe('2.00');
  });

  test('formats with a function', () => {
    expect(fmt(2, (n: number) => n.toFixed(1)).text).toBe('2.0');
  });

  test('formats a date with Intl options', () => {
    expect(fmt(new Date('2026-01-02T00:00:00Z'), { year: 'numeric', timeZone: 'UTC' }).text).toBe(
      '2026',
    );
  });

  test('prints a row value its Intl options cannot format', () => {
    expect(formatWith('two', { minimumFractionDigits: 2 })).toBe('two');
  });

  test('keeps the value beside the text', () => {
    const formatted = fmt(2, { minimumFractionDigits: 2 });
    expect(isFormatted(formatted)).toBe(true);
    expect(formatted.value).toBe(2);
    expect(isFormatted(2)).toBe(false);
  });
});

describe('literal', () => {
  test('marks a value as literal', () => {
    const marked = literal('  x ');
    expect(isLiteral(marked)).toBe(true);
    expect(marked.value).toBe('  x ');
    expect(isLiteral('x')).toBe(false);
  });
});
