import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { validateReport } from '../../core/test/validate.ts';
import { examples, goldenPath, normalized, readGolden, repo, runForReport } from './golden.ts';

const vitestBin = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);
// Node strips types itself from 22.18 on; earlier 22.x need the flag.
const stripTypes = (process.features as { typescript?: unknown }).typescript
  ? []
  : ['--experimental-strip-types'];

describe.for(examples)('the %s example', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    // Resolves Given.js to its sources.
    const report = await runForReport(repo, [
      ...stripTypes,
      '--conditions=@given-js/source',
      vitestBin,
      'run',
      // Node's own loader, so the config imports the plugin from source, not a stale dist/.
      '--configLoader',
      'native',
      // A --reporter flag replaces the configured reporters; Given.js's must stay.
      '--reporter=dot',
      '--config',
      join('examples', name, config),
    ]);
    expect(validateReport(report)).toEqual([]);
    if (process.env.UPDATE_GOLDEN) {
      writeFileSync(goldenPath(name), `${JSON.stringify(normalized(report), null, 2)}\n`);
    }
    expect(normalized(report)).toEqual(readGolden(name));
  });
});
