// Spike 4: throwaway. Three ways for the adapter to learn the row of a test.for case.
import { test, type TestOptions } from 'vitest';

export interface ScenarioMeta {
  scenario: { title?: string; caseIndex?: number; row?: string };
}

/** A worker-side handle, shared by every case of one `test.for`, since Vitest copies `meta`'s values by reference. */
export interface Handle {
  rows?: readonly unknown[];
  metaReads: number;
}

export const handles = new WeakMap<object, Handle>();
let pendingRows: readonly unknown[] | undefined;

/** Route C: rows marked with `cases(…)`, handed to the next `scenario(…)` call. */
export function cases<T>(rows: readonly T[]): T[] {
  pendingRows = rows;
  return rows as T[];
}

export function scenario(): TestOptions {
  const shared = {};
  const handle: Handle = { metaReads: 0, ...(pendingRows ? { rows: pendingRows } : {}) };
  pendingRows = undefined;
  handles.set(shared, handle);
  let index = 0;
  // Route A: Vitest reads `meta` once per test it registers, so a getter numbers the cases.
  return {
    get meta() {
      handle.metaReads++;
      if (!handle.rows && pendingPatchedRows) handle.rows = pendingPatchedRows;
      return { scenario: { caseIndex: index++ }, given: shared } as unknown as TestOptions['meta'];
    },
  } as TestOptions;
}

/** Route B: wrap `test.for` and `test.each` so they see the rows, and `extend` so extended tests do too. */
export function patchFor(): string[] {
  const patched: string[] = [];
  type Fn = ((...args: unknown[]) => unknown) & { __given?: true };
  const wrapRows = (owner: Record<string, unknown>, key: "for" | "each", name: string) => {
    const original = owner[key] as Fn;
    if (typeof original !== "function" || original.__given) return;
    const wrapped = function (this: unknown, rows: unknown, ...rest: unknown[]) {
      const register = original.call(this, rows, ...rest) as Fn;
      return (title: unknown, optionsOrFn: unknown, fnOrOptions: unknown) => {
        if (Array.isArray(rows) && optionsOrFn && typeof optionsOrFn === "object") pendingPatchedRows = rows;
        try {
          return register(title, optionsOrFn, fnOrOptions);
        } finally {
          pendingPatchedRows = undefined;
        }
      };
    };
    Object.assign(wrapped, { __given: true });
    owner[key] = wrapped;
    patched.push(name);
  };
  const patchChain = (chain: Record<string, unknown>, name: string) => {
    const fn = chain.fn as Record<string, unknown>;
    for (const key of ["for", "each"] as const) {
      wrapRows(chain, key, `${name}.${key}`);
      wrapRows(fn, key, `${name}.fn.${key}`);
    }
    const extend = fn.extend as Fn;
    if (extend.__given) return;
    const wrappedExtend = function (this: unknown, ...args: unknown[]) {
      const extended = extend.apply(this, args) as Record<string, unknown>;
      patchChain(extended, `${name}.extend()`);
      return extended;
    };
    Object.assign(wrappedExtend, { __given: true });
    fn.extend = wrappedExtend;
    chain.extend = wrappedExtend;
  };
  patchChain(test as unknown as Record<string, unknown>, "test");
  return patched;
}

export let pendingPatchedRows: readonly unknown[] | undefined;
