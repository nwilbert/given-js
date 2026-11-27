// Spike 4: throwaway. Route C: `cases(…)` hands a test.for's rows to its `scenario(…)`.
import type { TestOptions } from 'vitest';
import { type AnyNode, type CallSite, calleeName, callSite, findCall, where } from './source.ts';

interface Pending {
  rows: readonly unknown[];
  site: CallSite | undefined;
}

let pending: Pending | undefined;
let nextId = 0;
/** Rows by scenario ID, in the worker. `meta` carries only the ID, a string, so how Vitest copies it does not matter. */
export const rowsById = new Map<string, readonly unknown[]>();

export function cases<T>(rows: readonly T[]): T[] {
  if (pending) throw unclaimed(pending);
  pending = { rows, site: callSite(cases) };
  return rows as T[];
}

export function scenario(): TestOptions {
  const site = callSite(scenario);
  const found = site ? findCall(site, 'scenario') : undefined;
  if (site && found) check(site, found);
  const id = `scenario-${String(nextId++)}`;
  if (pending) rowsById.set(id, pending.rows);
  pending = undefined;
  return { meta: { given: { scenario: id } } } as TestOptions;
}

/** Throws where `cases(…)` is missing or misplaced. Without readable source, nothing is checked here. */
function check(site: CallSite, found: { node: AnyNode; ancestors: AnyNode[] }): void {
  const enclosing = found.ancestors.findLast((a) => a.type === 'CallExpression');
  const callee = enclosing?.callee as AnyNode | undefined;
  const table =
    callee?.type === 'CallExpression' && ['for', 'each'].includes(calleeName(callee) ?? '') ? callee : undefined;
  if (!table) {
    if (pending) {
      throw new Error(
        `${pending.site ? where(pending.site) : 'cases(…)'}: cases(…) belongs inside the parentheses of the test.for(…) or test.each(…) whose scenario(…) takes its rows, but the next scenario(…) is a plain test's, at ${where(site)}.`,
      );
    }
    return;
  }
  const rowsArgument = (table.arguments as AnyNode[])[0];
  const kind = calleeName(table) ?? 'for';
  if (rowsArgument?.type !== 'CallExpression' || calleeName(rowsArgument) !== 'cases') {
    throw new Error(`${where(site)}: wrap the rows of this test.${kind}(…) in cases(…), so Given.js knows each case's row.`);
  }
  const casesCall = pending?.site ? findCall(pending.site, 'cases') : undefined;
  if (pending?.site && casesCall?.node.start !== rowsArgument.start) throw unclaimed(pending);
}

function unclaimed(p: Pending): Error {
  return new Error(
    `${p.site ? where(p.site) : 'cases(…)'}: these cases(…) rows were never taken by a scenario(…). Give their test.for(…) a scenario(…).`,
  );
}

/** For the setup file: rows that no `scenario(…)` took once the file is collected. */
export function takeUnclaimed(): Error | undefined {
  const p = pending;
  pending = undefined;
  return p ? unclaimed(p) : undefined;
}
