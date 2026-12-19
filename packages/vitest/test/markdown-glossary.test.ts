import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { startVitest, type Vitest } from 'vitest/node';
import { nestedCoverage } from './nested-coverage.ts';
import { type GivenOptions, GivenReporter } from '../src/reporter.ts';
import { readReport } from '../../../test/golden.ts';
import { runner } from './run-fixtures.ts';

// This file starts Vitest runs of its own, which a slow CI runner can keep past the default limits:
// 5 seconds for a test, 10 for a hook.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const conditions = ['@given-js/source'];
const source = fileURLToPath(new URL('../src/index.ts', import.meta.url)).replaceAll('\\', '/');

const glossary = (rows: string) =>
  `| Term | Meaning |\n|---|---|\n| Guest | A person making a reservation. |\n${rows}`;

const steps = (name: string) => `import { test } from 'vitest';
import { Given, scenario, term } from '${source}';

test('A guest arrives', scenario(), () => {
  Given\`a \${term('${name}')} arrives\`;
});
`;

/** A project in the temp directory with `GLOSSARY.md` and one scenario file. */
function project(glossaryText: string | null, testFile: string): string {
  const root = mkdtempSync(join(tmpdir(), 'given-markdown-glossary-'));
  if (glossaryText !== null) writeFileSync(join(root, 'GLOSSARY.md'), glossaryText);
  writeFileSync(join(root, 'booking.test.ts'), testFile);
  return root;
}

const options: GivenOptions = { glossary: { file: 'GLOSSARY.md', format: 'table' } };

let vitest: Vitest | undefined;
afterEach(async () => {
  await vitest?.close();
  vitest = undefined;
  process.exitCode = 0;
});

async function run(root: string, watch = false, reporterOptions = options): Promise<void> {
  vitest = await startVitest(
    [],
    {
      watch,
      config: false,
      root,
      include: ['*.test.ts'],
      reporters: [new GivenReporter(reporterOptions)],
      runner,
      ...nestedCoverage(),
    },
    { resolve: { conditions }, ssr: { resolve: { conditions } } },
  );
}

/** The scenario's state and its errors' messages. */
function outcome(): { state: string | undefined; errors: string[] } {
  const testCase = vitest?.state
    .getTestModules()
    .flatMap((module) => [...module.children.allTests()])[0];
  const result = testCase?.result();
  return {
    state: result?.state,
    errors: (result?.errors ?? []).map((error) => error.message),
  };
}

describe('a Markdown glossary', () => {
  test('A step that names a term the Markdown glossary lacks fails', scenario(), async () => {
    Given`a ${Gj['Markdown glossary']} with the ${Gj.Term.l} Guest`;
    const glossaryText = glossary('');
    When`a ${Gj.Step.l} names Guestt through \`term('Guestt')\``;
    await run(project(glossaryText, steps('Guestt')));
    Then`that ${Gj.Step.l}'s test fails, saying the ${Gj.Glossary.l} has no such ${Gj.Term.l}`;
    expect(outcome()).toEqual({
      state: 'failed',
      errors: [expect.stringMatching(/^term\('Guestt'\) names no term of .*GLOSSARY\.md\.$/)],
    });
  });

  test('passes the step that names a term it has', async () => {
    await run(project(glossary(''), steps('Guest')));
    expect(outcome()).toEqual({ state: 'passed', errors: [] });
  });

  test('is in the report, its terms read from the file', async () => {
    const root = project(glossary(''), steps('Guest'));
    await run(root, false, { ...options, output: join(root, 'reports') });
    expect(readReport(join(root, 'reports')).glossary?.terms.map((t) => t.id)).toEqual(['guest']);
  });

  test('that cannot be read fails the step that names a term, with why', async () => {
    await run(project(null, steps('Guest')));
    expect(outcome()).toEqual({
      state: 'failed',
      errors: [expect.stringMatching(/^glossary file not found: .*GLOSSARY\.md\.$/)],
    });
  });

  test('is read afresh for each watch mode rerun', async () => {
    const root = project(glossary(''), steps('Room'));
    await run(root, true);
    expect(outcome().state).toBe('failed');
    writeFileSync(join(root, 'GLOSSARY.md'), glossary('| Room | A bookable room. |\n'));
    // The glossary is no module a test imports, so a change to the test file reruns it.
    writeFileSync(join(root, 'booking.test.ts'), `${steps('Room')}\n`);
    await expect.poll(() => outcome().state, { timeout: 15_000 }).toBe('passed');
  });
});
