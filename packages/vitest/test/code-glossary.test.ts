import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { startVitest, type Vitest } from 'vitest/node';
import { given } from '../src/plugin.ts';
import { GivenReporter } from '../src/reporter.ts';
import { readReport } from './golden.ts';
import { runner } from './run-fixtures.ts';

const conditions = ['@given-js/source'];
const source = fileURLToPath(new URL('../src/index.ts', import.meta.url)).replaceAll('\\', '/');

const language = (terms: string) =>
  `import { glossary } from '${source}';\n\n` +
  `export const pg = glossary();\n` +
  `export const Guest = pg.actor('Guest', 'Person booking a **room**.');\n` +
  `${terms}\n`;

const steps = `import { test } from 'vitest';
import { scenario, When } from '${source}';
import { Guest } from './language.ts';

test('A guest books', scenario(), () => {
  When\`\${Guest} books\`;
});
`;

/** A project in the temp directory with `language.ts` and one scenario naming its Guest. */
function project(languageModule: string): string {
  const root = mkdtempSync(join(tmpdir(), 'given-code-glossary-'));
  writeFileSync(join(root, 'language.ts'), languageModule);
  writeFileSync(join(root, 'booking.test.ts'), steps);
  return root;
}

let vitest: Vitest | undefined;
afterEach(async () => {
  await vitest?.close();
  vitest = undefined;
  process.exitCode = 0;
});

async function run(root: string, reporter: GivenReporter, watch = false): Promise<Vitest> {
  vitest = await startVitest(
    [],
    {
      watch,
      config: false,
      root,
      include: ['*.test.ts'],
      reporters: [reporter],
      runner,
      // The main process imports the glossary module too; inlined, its Core is the source's
      // rather than whatever dist/ Node would load.
      server: { deps: { inline: ['@given-js/core', '@given-js/vitest'] } },
    },
    {
      resolve: { conditions },
      ssr: { resolve: { conditions } },
      environments: { __vitest__: { resolve: { conditions } } },
    },
  );
  return vitest;
}

describe('a code glossary', () => {
  test('is in the report, with its kinds, definitions and sources', async () => {
    const root = project(language(`export const Room = pg.section('Booking').workObject('Room');`));
    const output = join(root, 'reports');
    await run(root, new GivenReporter({ output, glossary: { module: 'language.ts' } }));
    const report = readReport(output);
    expect(report.glossary?.terms).toEqual([
      {
        id: 'guest',
        kind: 'actor',
        canonical: 'Guest',
        definition: {
          text: 'Person booking a **room**.',
          parts: [
            { value: 'Person booking a ' },
            { term_id: 'room', display: 'room' },
            { value: '.' },
          ],
        },
        source: { relpath: 'language.ts', line: 4 },
        section: null,
        avoid: [],
      },
      {
        id: 'room',
        kind: 'object',
        canonical: 'Room',
        definition: null,
        source: { relpath: 'language.ts', line: 5 },
        section: 'Booking',
        avoid: [],
      },
    ]);
    expect(report.scenarios[0]?.steps[0]?.narration.parts[0]).toEqual({
      term_id: 'guest',
      display: 'Guest',
    });
  });

  test('is read afresh on each run, so a rerun sees an edited module', async () => {
    const root = project(language(''));
    const output = join(root, 'reports');
    const reporter = new GivenReporter({ output, glossary: { module: 'language.ts' } });
    const running = await run(root, reporter, true);
    writeFileSync(
      join(root, 'language.ts'),
      language(`export const Room = pg.workObject('Room');`),
    );
    await running.rerunTestSpecifications(await running.globTestSpecifications());
    expect(readReport(output).glossary?.terms.map((t) => t.id)).toEqual(['guest', 'room']);
  });

  test('a module exporting no glossary fails the run and writes no report', async () => {
    const root = project(`export const nothing = 1;\n`);
    const reporter = new GivenReporter({
      output: join(root, 'reports'),
      glossary: { module: 'language.ts' },
    });
    await run(root, reporter);
    expect(reporter.written).toBeNull();
    expect(process.exitCode).toBe(1);
  });

  test('a module that throws fails the run and writes no report', async () => {
    const root = project(language(`throw new Error('broken language');`));
    const reporter = new GivenReporter({
      output: join(root, 'reports'),
      glossary: { module: 'other.ts' },
    });
    writeFileSync(join(root, 'other.ts'), `throw new Error('broken language');\n`);
    await run(root, reporter);
    expect(reporter.written).toBeNull();
    expect(process.exitCode).toBe(1);
  });

  test('the plugin refuses a Markdown file and a code module together', () => {
    expect(() =>
      given({ glossary: { file: 'GLOSSARY.md', format: 'table', module: 'language.ts' } }),
    ).toThrow('Given.js: given({ glossary }) takes a Markdown file or a code module, not both.');
  });
});
