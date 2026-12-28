import {
  captureCallSite,
  caseRow,
  declaredScenario,
  GivenError,
  isObjectRow,
  piecesText,
  rowKeyOf,
  tagList,
  type TitlePiece,
} from '@given-js/core/adapter';
import { GIVEN_TAG, type GivenAnnotation, RESERVED } from './recording.ts';

export interface ScenarioOptions {
  tags?: string | readonly string[];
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
  const title = declaredScenario(site, Object.keys(row ?? {}))?.title ?? null;
  const key = calls++;
  if (row !== undefined) {
    if (!isObjectRow(row)) {
      throw new GivenError(
        'scenario({ row }): a row is an object, whose keys become the parameter table’s columns.',
      );
    }
    rows.set(key, row);
  }
  const tags = tagList(options.tags).map((tag) => tag.replace(/^@/, ''));
  const given: GivenAnnotation = {
    key,
    tags,
    groupCases: options.groupCases ?? true,
    site,
    title,
    row: row ? caseRow(row, Object.keys(row)) : null,
    filledTitle: row && title ? filledTitle(title, row as Record<string, unknown>) : null,
  };
  return {
    tag: [...tags.map((tag) => `@${tag}`), GIVEN_TAG],
    annotation: { type: RESERVED, description: JSON.stringify(given) },
  };
}

export function rowOf(key: number): object | undefined {
  return rows.get(key);
}

/** The title as Playwright shows it for `row`, or null where a substitution names no row key. */
function filledTitle(title: TitlePiece[], row: Record<string, unknown>): string | null {
  let filled = '';
  for (const piece of title) {
    if (!('shape' in piece)) {
      filled += piecesText([piece]);
      continue;
    }
    const { shape } = piece;
    const key = rowKeyOf(shape);
    if (key === null || !Object.hasOwn(row, key)) return null;
    const value = row[key];
    filled += shape.kind === 'phrase' ? (value ? shape.whenTrue : shape.whenFalse) : String(value);
  }
  return filled;
}
