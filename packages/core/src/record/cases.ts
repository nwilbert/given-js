// Vitest's test.for and test.each: cases(…) hands their rows to the scenario(…) among their
// options, which claims them while Vitest collects the file, and the runner finds each case's row.
// Core holds it, not the adapter, since it reads the source through source/.
import type { CallSite, TitlePiece } from '../capture.ts';
import { captureCallSite, describeSite } from '../source/call-site.ts';
import {
  checkScenarioSite,
  forgetSources,
  nodeStartAt,
  readScenarioCall,
} from '../source/parse.ts';
import { GivenError } from '../errors.ts';
import { shared } from '../shared.ts';
import { withPlaceholders } from '../title-tokens.ts';
import { isObjectRow } from './case-row.ts';

/** Hands a `test.for` or `test.each`'s rows to the `scenario(…)` that JavaScript evaluates next. */
export function cases<T extends object>(rows: readonly T[]): T[] {
  const s = state();
  if (s.pending) throw unclaimed(s.pending);
  const first = rows[0];
  const keys = new Set(first ? Object.keys(first) : []);
  for (const row of rows) {
    if (!isObjectRow(row) || !sameKeys(Object.keys(row), keys)) {
      throw new GivenError(
        'cases(…): rows are objects with the same keys, which become the parameter table’s columns.',
      );
    }
  }
  s.pending = { rows, site: captureCallSite(cases) };
  return rows as T[];
}

export interface ClaimedScenario {
  scenarioId: string;
  title: TitlePiece[] | null;
}

/**
 * Called by an adapter's `scenario(…)` with its own call site: takes the pending rows and
 * throws, while the runner collects the file, where `cases(…)` is missing or misplaced or no
 * test takes the `scenario(…)` among its options.
 */
export function claimScenario(site: CallSite | null): ClaimedScenario {
  const s = state();
  const pending = s.pending;
  s.pending = null;
  const scenarioId = `scenario-${String(s.nextId++)}`;
  const attempted = site ? readScenarioCall(site) : null;
  const read = attempted && !('unread' in attempted) ? attempted : null;
  checkScenarioSite(site);
  if (read && site) {
    if (read.table && !read.casesArgument) {
      throw new GivenError(
        pending
          ? `${where(pending)}: write cases(…) inside the parentheses of the test.${read.table}(…) at ${describeSite(site)}, as test.${read.table}(cases([…])), so Given.js knows whose rows they are.`
          : `${describeSite(site)}: wrap the rows of this test.${read.table}(…) in cases(…), so Given.js knows each case's row.`,
      );
    }
    if (!read.table && pending) {
      throw new GivenError(
        `${where(pending)}: cases(…) belongs inside the parentheses of the test.for(…) or test.each(…) whose scenario(…) takes its rows, but the next scenario(…) is a plain test's, at ${describeSite(site)}.`,
      );
    }
    const start = pending?.site ? nodeStartAt(pending.site, 'cases') : null;
    if (read.casesArgument && pending && start !== null && start !== read.casesArgument.start) {
      throw unclaimed(pending);
    }
  }
  if (pending) s.rows.set(scenarioId, pending.rows);
  return {
    scenarioId,
    title: read?.title ? vitestTitle(read.title) : null,
  };
}

/** Vitest's titles hold placeholders, not substitutions: one with a substitution is none it can read. */
function vitestTitle(pieces: TitlePiece[]): TitlePiece[] | null {
  return pieces.every((piece) => 'literal' in piece) ? withPlaceholders(pieces) : null;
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

/** Rows that no `scenario(…)` took, once the runner has collected a file. */
export function takeUnclaimedRows(): Error | null {
  const s = state();
  const pending = s.pending;
  s.pending = null;
  return pending ? unclaimed(pending) : null;
}

interface Pending {
  rows: readonly object[];
  site: CallSite | null;
}

interface State {
  pending: Pending | null;
  rows: Map<string, readonly object[]>;
  nextId: number;
}

function state(): State {
  return shared('given-js.rows', () => ({ pending: null, rows: new Map(), nextId: 0 }));
}

function unclaimed(pending: Pending): GivenError {
  return new GivenError(
    `${where(pending)}: these cases(…) rows were never taken by a scenario(…). Give their test.for(…) a scenario(…).`,
  );
}

function where(pending: Pending): string {
  return pending.site ? describeSite(pending.site) : 'cases(…)';
}

/** The first row's order sets the columns', so another row may list its keys in any order. */
function sameKeys(keys: string[], first: Set<string>): boolean {
  return keys.length === first.size && keys.every((key) => first.has(key));
}
