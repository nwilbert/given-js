// A Vitest scenario as its scenario(…) call declares it, and the rows of the test.for it marks, which
// the runner finds each case's row in. Core holds it, not the adapter, since it reads the source
// through source/.
import type { CallSite, TitlePiece } from '../capture.ts';
import { declaredScenario } from '../glossary/title-readings.ts';
import { describeSite } from '../source/call-site.ts';
import { forgetSources, type ScenarioCall } from '../source/parse.ts';
import { GivenError } from '../errors.ts';
import { shared } from '../shared.ts';
import { withPlaceholders } from '../title-tokens.ts';
import { isObjectRow } from './case-row.ts';

interface ClaimedScenario {
  scenarioId: string;
  /** The title as declared, each of Vitest's placeholders a substitution too. */
  title: TitlePiece[] | null;
}

/**
 * Called by an adapter's `scenario({ rows })` with its own call site: keeps the rows and throws,
 * while the runner collects the file, where they are no rows, missing or not those of its
 * `test.for`, or where no test takes the `scenario(…)` among its options.
 */
export function claimScenario(site: CallSite | null, rows?: readonly object[]): ClaimedScenario {
  const s = state();
  const scenarioId = `scenario-${String(s.nextId++)}`;
  const read = declaredScenario(site);
  if (rows) checkRows(rows);
  if (read && site) checkTable(read, site, rows !== undefined);
  if (rows) s.rows.set(scenarioId, rows);
  return { scenarioId, title: read?.title ? withPlaceholders(read.title) : null };
}

export function rowsFor(scenarioId: string): readonly object[] | undefined {
  return state().rows.get(scenarioId);
}

/**
 * Forgets the rows and sources of the files the worker ran, under either runner. Under
 * `isolate: false` one worker runs file after file, and both would grow with every file and go
 * stale in watch mode.
 */
export function forgetFiles(): void {
  state().rows.clear();
  forgetSources();
}

function checkRows(rows: readonly object[]): void {
  // Types hold rows to an array of objects, and JavaScript to nothing.
  const list = Array.isArray(rows) ? rows : [null];
  const keys = new Set(isObjectRow(list[0]) ? Object.keys(list[0]) : []);
  if (list.every((row) => isObjectRow(row) && sameKeys(Object.keys(row), keys))) return;
  throw new GivenError(
    'scenario({ rows }): rows are an array of objects with the same keys, which become the parameter table’s columns.',
  );
}

function checkTable(read: ScenarioCall, site: CallSite, named: boolean): void {
  const { table, sameRows } = read;
  if (table && !named) {
    throw new GivenError(
      `${describeSite(site)}: name the rows of this test.${table}(…) in its scenario({ rows }), so Given.js knows each case's row.`,
    );
  }
  if (!table && named) {
    throw new GivenError(
      `${describeSite(site)}: scenario({ rows }) names the rows of a test.for(…) or test.each(…), and this test has none.`,
    );
  }
  if (table && sameRows === false) {
    throw new GivenError(
      `${describeSite(site)}: this test.${table}(…) runs over other rows than its scenario({ rows }) names. Give both the same variable: test.${table}(rows)('…', scenario({ rows }), …).`,
    );
  }
}

interface State {
  rows: Map<string, readonly object[]>;
  nextId: number;
}

function state(): State {
  return shared('given-js.rows', () => ({ rows: new Map(), nextId: 0 }));
}

/** The first row's order sets the columns', so another row may list its keys in any order. */
function sameKeys(keys: string[], first: Set<string>): boolean {
  return keys.length === first.size && keys.every((key) => first.has(key));
}
