import { join } from 'node:path';
import { describe, test } from 'vitest';
import { examples, expectGolden, repo, runForReport, vitestCli } from './golden.ts';

describe.for(examples)('the %s example', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    const report = await runForReport(
      repo,
      // A --reporter flag replaces the configured reporters; Given.js's must stay.
      vitestCli('run', '--reporter=dot', '--config', join('examples', name, config)),
    );
    expectGolden(name, report, process.env.UPDATE_GOLDEN !== undefined);
  });
});
