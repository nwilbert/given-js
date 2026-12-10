import { captureCallSite, caseRow, GivenError, readTitle } from '@given-js/core';
import { type GivenAnnotation, RESERVED } from './recording.ts';

export interface ScenarioOptions {
  tags?: string[];
  /** Group the tests of a loop, or of several projects, into one scenario with a parameter table. */
  groupCases?: boolean;
  /** The row of a loop this test runs: an object whose keys are the parameter table's columns. */
  row?: object;
}

/** Playwright's test details, which `scenario(…)` returns. */
export interface ScenarioDetails {
  tag: string[];
  annotation: { type: string; description: string };
}

// Every process that loads a test file evaluates its scenario(…) calls, so a worker finds the
// row of the test it runs here.
const rows = new Map<number, object>();
let calls = 0;

/** Playwright test details that make the test a scenario: `test('…', scenario(), async () => …)`. */
export function scenario(options: ScenarioOptions = {}): ScenarioDetails {
  const site = captureCallSite(scenario);
  const { row } = options;
  const key = calls++;
  if (row !== undefined) {
    if (!isRow(row)) {
      throw new GivenError(
        'scenario({ row }): a row is an object, whose keys become the parameter table’s columns.',
      );
    }
    rows.set(key, row);
  }
  const tags = (options.tags ?? []).map((tag) => tag.replace(/^@/, ''));
  const given: GivenAnnotation = {
    key,
    tags,
    groupCases: options.groupCases ?? true,
    site,
    title: row && site ? readTitle(site) : null,
    row: row ? caseRow(row, Object.keys(row), 0) : null,
  };
  return {
    tag: [...tags.map((tag) => `@${tag}`), '@given'],
    annotation: { type: RESERVED, description: JSON.stringify(given) },
  };
}

export function rowOf(key: number): object | undefined {
  return rows.get(key);
}

/** Types hold a row to an object, which an array is too, and JavaScript to nothing. */
function isRow(row: unknown): boolean {
  return typeof row === 'object' && row !== null && !Array.isArray(row);
}
