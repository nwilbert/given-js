import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { attach, scenario, Then } from '../../../src/index.ts';
import { png } from '../../../../../test/png.ts';

/** Fakes files for the whole block, so that a test's images are handed over meanwhile. */
function fakeFiles(fakes: Partial<typeof fs>): void {
  // Not all of fs, some of which only has a getter.
  const { openSync, writeFileSync, renameSync } = fs;
  beforeAll(() => {
    Object.assign(fs, fakes);
    syncBuiltinESMExports();
  });
  afterAll(() => {
    Object.assign(fs, { openSync, writeFileSync, renameSync });
    syncBuiltinESMExports();
  });
}

describe('that lacks the staging folder', () => {
  const missing = () => {
    throw new Error('ENOENT');
  };
  fakeFiles({ openSync: missing, writeFileSync: missing, renameSync: missing });

  test('Faking an empty disk', scenario(), () => {
    Then`the image is kept all the same`;
    attach('Empty', png('empty'));
  });
});

describe('that takes every file', () => {
  const taken = () => undefined;
  fakeFiles({ writeFileSync: taken, renameSync: taken });

  test('Faking every write', scenario(), () => {
    Then`the image is kept all the same`;
    attach('Taken', png('taken'));
  });
});
