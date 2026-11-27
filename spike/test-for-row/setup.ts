import { beforeEach } from 'vitest';
import { handles, patchFor } from './adapter.ts';

const patched = process.env.SPIKE_PATCH === '1' ? patchFor() : [];

declare global {
  var __spikeCase: { index: number; row: unknown; reads: number; patched: string[] } | undefined;
}

beforeEach(({ task }) => {
  globalThis.__spikeCase = undefined;
  const given = (task.meta as { given?: object }).given;
  const handle = given && handles.get(given);
  if (!handle) return;
  // The cases of one test.for are consecutive siblings sharing the same `given` object.
  const siblings = (task.suite?.tasks ?? task.file.tasks).filter((t) => (t.meta as { given?: object }).given === given);
  const index = siblings.indexOf(task);
  const row = handle.rows?.[index];
  globalThis.__spikeCase = { index, row, reads: handle.metaReads, patched };
  (task.meta as Record<string, unknown>).spike = { index, row: JSON.stringify(row) ?? null, reads: handle.metaReads };
});
