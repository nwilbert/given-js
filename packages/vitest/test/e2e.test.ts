import { join } from 'node:path';
import { describe, test } from 'vitest';
import { examples, expectGolden, repo, runForReport } from '../../../test/golden.ts';
import { vitestCli } from './run-vitest.ts';

describe.for(examples.vitest)('the %s example', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    const written = await runForReport(
      repo,
      // A --reporter flag replaces the configured reporters; Given.js's must stay.
      vitestCli('run', '--reporter=dot', '--config', join('examples', name, config)),
    );
    expectGolden(name, written, process.env.UPDATE_GOLDEN !== undefined);
  });
});
