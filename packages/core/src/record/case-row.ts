// A case's row, however a runner hands it over: Vitest's through scenario({ rows }),
// Playwright's through scenario({ row }).
import type { CaseRow } from '../capture.ts';
import { printValue } from '../printer.ts';

// Symbol.for: rows go in through the test file's copy of Core and come out through the runner's.
const CUSTOM_ID = Symbol.for('given-js.case-id');

/** Gives a row a custom case ID. Returns the row itself, so removing Given.js unwraps the call. */
export function named<T extends object>(id: string, row: T): T {
  Object.defineProperty(row, CUSTOM_ID, { value: id, enumerable: false, configurable: true });
  return row;
}

export function customIdOf(row: object): string | null {
  const id = (row as Record<symbol, unknown>)[CUSTOM_ID];
  return typeof id === 'string' ? id : null;
}

/** A case's row as the report takes it: its cells in the order of `keys`, the first row's. */
export function caseRow(row: object, keys: string[]): CaseRow {
  const values = row as Record<string, unknown>;
  const cells: Record<string, string | boolean> = {};
  for (const key of keys) {
    const value = values[key];
    cells[key] = typeof value === 'boolean' ? value : printValue(value);
  }
  return { cells, customId: customIdOf(row) };
}

/** Types hold a row to an object, which an array is too, and JavaScript to nothing. */
export function isObjectRow(row: unknown): row is object {
  return typeof row === 'object' && row !== null && !Array.isArray(row);
}
