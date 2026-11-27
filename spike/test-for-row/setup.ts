import { beforeAll, beforeEach } from 'vitest';
import { rowsById, takeUnclaimed } from './adapter.ts';

declare global {
  var __spikeCase: { index: number; row: unknown } | undefined;
}

interface GivenMeta {
  given?: { scenario?: string };
}

// Runs once the whole file is collected, so leftover rows mean a cases(…) that no scenario(…) took.
beforeAll(() => {
  const error = takeUnclaimed();
  if (error) throw error;
});

beforeEach(({ task }) => {
  globalThis.__spikeCase = undefined;
  const id = (task.meta as GivenMeta).given?.scenario;
  if (!id) return;
  // The cases of one test.for are registered as siblings carrying the same scenario ID, in row order.
  const siblings = (task.suite?.tasks ?? task.file.tasks).filter(
    (t) => (t.meta as GivenMeta).given?.scenario === id,
  );
  const rows = rowsById.get(id);
  if (siblings.length > 1 && !rows) {
    throw new Error(
      `"${task.name}" is one of ${String(siblings.length)} cases sharing one scenario(…), but Given.js has no rows for them: wrap the rows of their test.for(…) in cases(…).`,
    );
  }
  if (rows && rows.length !== siblings.length) {
    throw new Error(`expected ${String(rows.length)} cases, found ${String(siblings.length)}`);
  }
  const index = siblings.indexOf(task);
  const row = rows?.[index];
  globalThis.__spikeCase = { index, row };
  (task.meta as Record<string, unknown>).spike = { index, row: JSON.stringify(row) ?? null };
});
