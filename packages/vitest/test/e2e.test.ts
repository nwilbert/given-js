import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, test } from 'vitest';
import type { ErrorInfo, Report } from '@given-js/core';
import { validateReport } from '../../core/test/validate.ts';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const vitestBin = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);
// Node strips types itself from 22.18 on; earlier 22.x need the flag.
const stripTypes = (process.features as { typescript?: unknown }).typescript
  ? []
  : ['--experimental-strip-types'];

/** Runs an example through the Vitest CLI, resolving Given.js to its sources, and reads its report. */
async function runExample(name: string, config: string): Promise<Report> {
  const output = mkdtempSync(join(tmpdir(), 'given-e2e-'));
  await promisify(execFile)(
    process.execPath,
    [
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
    ],
    { cwd: repo, env: { ...process.env, GIVEN_OUTPUT: output, NO_COLOR: '1' } },
  ).catch((error: unknown) => {
    // The examples hold one failing scenario on purpose, so Vitest exits with 1.
    if ((error as { code?: number }).code !== 1) throw error;
  });
  return JSON.parse(readFileSync(join(output, 'report.json'), 'utf8')) as Report;
}

/** Drops what every run rewrites: the time, the commit, durations, versions and internal frames. */
function normalized(report: Report): Report {
  const copy = structuredClone(report);
  copy.metadata.timestamp = '<timestamp>';
  copy.metadata.commit_sha = '<sha>';
  for (const tool of copy.metadata.tools) tool.version = '<version>';
  for (const scenario of copy.scenarios) {
    scenario.duration_ms = 0;
    if (scenario.error) scenario.error = withoutInternalFrames(scenario.error);
  }
  return copy;
}

function withoutInternalFrames(error: ErrorInfo): ErrorInfo {
  return {
    ...error,
    frames: error.frames.filter((f) => !f.is_internal),
    causes: error.causes.map((c) => ({ ...c, frames: c.frames.filter((f) => !f.is_internal) })),
    further: error.further.map(withoutInternalFrames),
  };
}

describe.for([
  ['coffeeshop', 'vitest.config.ts'],
  ['coffeeshop-js', 'vitest.config.js'],
  ['table-glossary', 'vitest.config.ts'],
] as const)('the %s example', ([name, config]) => {
  test('writes the committed report', { timeout: 120_000 }, async () => {
    const report = await runExample(name, config);
    expect(validateReport(report)).toEqual([]);
    const golden = join(repo, 'examples', name, 'report.json');
    if (process.env.UPDATE_GOLDEN) {
      writeFileSync(golden, `${JSON.stringify(normalized(report), null, 2)}\n`);
    }
    expect(normalized(report)).toEqual(JSON.parse(readFileSync(golden, 'utf8')));
  });
});
