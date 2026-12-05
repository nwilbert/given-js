import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { validateReport } from '../../core/test/validate.ts';
import {
  examples,
  goldenPath,
  normalized,
  readGolden,
  repo,
  runForReport,
  vitestCli,
  writeJson,
} from './golden.ts';

describe.for(examples)('the %s example', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    const report = await runForReport(
      repo,
      // A --reporter flag replaces the configured reporters; Given.js's must stay.
      vitestCli('run', '--reporter=dot', '--config', join('examples', name, config)),
    );
    expect(validateReport(report)).toEqual([]);
    if (process.env.UPDATE_GOLDEN) {
      writeJson(goldenPath(name), normalized(report));
    }
    expect(normalized(report)).toEqual(readGolden(name));
  });
});
