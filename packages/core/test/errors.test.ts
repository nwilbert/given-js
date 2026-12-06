import { AssertionError } from 'node:assert';
import { describe, expect, test } from 'vitest';
import { GivenError, invariant } from '../src/errors.ts';
import { GroupingError } from '../src/grouping/errors.ts';

const BRAND: unique symbol = Symbol.for('given-js.error') as never;

describe('invariant', () => {
  test("throws an AssertionError, as Python's assert does, never a GivenError", () => {
    expect(() => {
      invariant(true, 'holds');
    }).not.toThrow();
    let thrown: unknown;
    try {
      invariant(0, 'a group without cases');
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(AssertionError);
    expect(thrown).toHaveProperty('message', 'a group without cases');
    expect(thrown).not.toBeInstanceOf(GivenError);
  });
});

describe('GivenError', () => {
  test('is recognised when another copy of Core threw it, as a module the reporter imports does', () => {
    // What a second copy of errors.ts builds: its own class, carrying the same brand.
    class OtherCopy extends Error {
      readonly [BRAND] = true;
    }
    expect(new OtherCopy('refused') instanceof GivenError).toBe(true);
  });

  test('is not any error', () => {
    expect(new Error('plain') instanceof GivenError).toBe(false);
    expect({ message: 'text' } instanceof GivenError).toBe(false);
  });

  test('keeps its subclasses apart', () => {
    expect(new GroupingError('grouping') instanceof GivenError).toBe(true);
    expect(new GivenError('plain') instanceof GroupingError).toBe(false);
  });
});
