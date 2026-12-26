import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { validateReport } from '../../../test/validate.ts';
import { imageProblems, imagesIn, normalized, readReport, runNode } from '../../../test/golden.ts';
import { vitestCli } from './run-vitest.ts';

const fixture = fileURLToPath(new URL('fixtures/shards/', import.meta.url));

function temp(): string {
  return mkdtempSync(join(tmpdir(), 'given-shards-'));
}

/** Runs the fixture through the Vitest CLI with `args`, writing any report into `output`. */
async function run(output: string, ...args: string[]): Promise<string> {
  const env = { GIVEN_OUTPUT: output, GIVEN_LINT: 'true' };
  const { code, stdout, stderr } = await runNode(fixture, vitestCli(...args), env);
  // The fixture holds one failing scenario on purpose: a run that includes it exits with 1.
  if (code > 1) throw new Error(`Vitest exited with ${String(code)}: ${stderr}`);
  return stdout;
}

async function shard(index: number, blobs: string, output: string): Promise<string> {
  return await run(
    output,
    'run',
    `--shard=${String(index)}/2`,
    '--reporter=blob',
    `--outputFile=${join(blobs, `${String(index)}.json`)}`,
  );
}

describe('sharded runs', () => {
  test('a shard writes no report and runs no lint', { timeout: 60_000 }, async () => {
    const output = temp();
    const stdout = await shard(1, temp(), output);
    expect(existsSync(join(output, 'report.json'))).toBe(false);
    expect(stdout).not.toContain('narration lint');
  });

  test(
    'Merged Vitest shards write the report an unsharded run writes',
    { timeout: 120_000, ...scenario() },
    async () => {
      Given`a suite of two ${Gj.Scenario.l.s} run as two ${Gj.Shard.l.s}, each writing a blob`;
      const blobs = temp();
      await shard(1, blobs, temp());
      await shard(2, blobs, temp());
      When`\`vitest --merge-reports\` merges the blobs`;
      const merged = temp();
      const stdout = await run(merged, 'run', '--merge-reports', blobs, '--reporter=dot');
      Then`it writes the ${Gj.Report.l} an unsharded run of the suite writes`;
      const unsharded = temp();
      await run(unsharded, 'run', '--reporter=dot');
      const report = readReport(merged);
      expect(validateReport(report)).toEqual([]);
      expect(normalized(report)).toEqual(normalized(readReport(unsharded)));
      expect(report.scenarios.length).toBe(2);
      Then`the images beside it are the same too`;
      expect(imageProblems({ report, dir: merged })).toEqual([]);
      expect(Object.keys(imagesIn(merged))).toHaveLength(3);
      expect(imagesIn(merged)).toEqual(imagesIn(unsharded));
      Then`the ${Gj['Narration lint'].l} runs on the merged ${Gj.Report.l}`;
      expect(stdout).toContain('Given.js: narration lint');
    },
  );
});
