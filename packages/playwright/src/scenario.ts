import {
  captureCallSite,
  caseRow,
  GivenError,
  isObjectRow,
  readTitle,
  type TitlePiece,
} from '@given-js/core';
import { GIVEN_TAG, type GivenAnnotation, RESERVED } from './recording.ts';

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
    if (!isObjectRow(row)) {
      throw new GivenError(
        'scenario({ row }): a row is an object, whose keys become the parameter table’s columns.',
      );
    }
    rows.set(key, row);
  }
  const tags = (options.tags ?? []).map((tag) => tag.replace(/^@/, ''));
  const title = row && site ? readTitle(site) : null;
  const given: GivenAnnotation = {
    key,
    tags,
    groupCases: options.groupCases ?? true,
    site,
    title,
    row: row ? caseRow(row, Object.keys(row)) : null,
    filledTitle: row && title ? filled(title, row as Record<string, unknown>) : null,
  };
  return {
    tag: [...tags.map((tag) => `@${tag}`), GIVEN_TAG],
    annotation: { type: RESERVED, description: JSON.stringify(given) },
  };
}

export function rowOf(key: number): object | undefined {
  return rows.get(key);
}

/** The key the next scenario(…) call gets. */
export function nextKey(): number {
  return calls;
}

/** Forgets the rows of the scenario(…) calls before the one that got `key`. */
export function forgetRowsBefore(key: number): void {
  for (const each of rows.keys()) if (each < key) rows.delete(each);
}

function filled(title: TitlePiece[], row: Record<string, unknown>): string | null {
  let text = '';
  for (const piece of title) {
    if ('literal' in piece) {
      text += piece.literal;
      continue;
    }
    const { shape } = piece;
    if (shape.kind === 'name' && Object.hasOwn(row, shape.text)) text += String(row[shape.text]);
    else if (shape.kind === 'phrase' && Object.hasOwn(row, shape.name)) {
      text += row[shape.name] ? shape.whenTrue : shape.whenFalse;
    } else return null;
  }
  return text;
}
