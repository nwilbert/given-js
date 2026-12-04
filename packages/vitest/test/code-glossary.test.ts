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

// A scenario that leaves the glossary module alone, so a failed run is Given.js's doing.
const plainSteps = `import { test } from 'vitest';
import { scenario, When } from '${source}';

test('A guest books', scenario(), () => {
  When\`a guest books\`;
});
`;

/** A project in the temp directory with `language.ts` and one scenario file. */
function project(languageModule: string, testFile = steps): string {
  const root = mkdtempSync(join(tmpdir(), 'given-code-glossary-'));
  writeFileSync(join(root, 'language.ts'), languageModule);
  writeFileSync(join(root, 'booking.test.ts'), testFile);
  return root;
}

/** Keeps what the reporter logs as errors. */
class CapturingReporter extends GivenReporter {
  readonly errors: string[] = [];

  override onInit(vitest: Vitest): void {
    const error = vitest.logger.error.bind(vitest.logger);
    vitest.logger.error = (...args: unknown[]) => {
      this.errors.push(String(args[0]));
      error(...args);
    };
    super.onInit(vitest);
  }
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

function failing(languageModule: string): { root: string; reporter: CapturingReporter } {
  const root = project(languageModule, plainSteps);
  const reporter = new CapturingReporter({
    output: join(root, 'reports'),
    glossary: { module: 'language.ts' },
  });
  return { root, reporter };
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

  test('is read afresh when watch mode reruns after the module changes', async () => {
    const root = project(language(''));
    const output = join(root, 'reports');
    await run(root, new GivenReporter({ output, glossary: { module: 'language.ts' } }), true);
    writeFileSync(
      join(root, 'language.ts'),
      language(`export const Room = pg.workObject('Room');`),
    );
    // The watcher reruns the scenario that imports the module, and its report has the new term.
    await expect
      .poll(() => readReport(output).glossary?.terms.map((t) => t.id), { timeout: 15_000 })
      .toEqual(['guest', 'room']);
  });

  test('a module exporting no glossary fails the run, naming the module', async () => {
    const { root, reporter } = failing(`export const nothing = 1;\n`);
    await run(root, reporter);
    expect(reporter.errors).toEqual([
      'Given.js: language.ts exports no glossary(); export const pg = glossary();',
    ]);
    expect(reporter.written).toBeNull();
    expect(process.exitCode).toBe(1);
  });

  test('a module that throws fails the run with its message', async () => {
    const { root, reporter } = failing(language(`throw new Error('broken language');`));
    await run(root, reporter);
    expect(reporter.errors).toEqual([
      'Given.js: cannot load the glossary module language.ts: broken language',
    ]);
    expect(reporter.written).toBeNull();
    expect(process.exitCode).toBe(1);
  });

  test('a refused declaration fails the run with its own message', async () => {
    const { root, reporter } = failing(language(`pg.actor('Guest', 'Someone else.');`));
    await run(root, reporter);
    expect(reporter.errors).toEqual([
      expect.stringMatching(/^Given\.js: term 'Guest' \(id 'guest'\) conflicts with /),
    ]);
  });

  test('the plugin refuses a Markdown file and a code module together', () => {
    expect(() =>
      given({ glossary: { file: 'GLOSSARY.md', format: 'table', module: 'language.ts' } }),
    ).toThrow('Given.js: given({ glossary }) takes a Markdown file or a code module, not both.');
  });

  test('the plugin takes a module left undefined as none', () => {
    expect(() =>
      given({ glossary: { file: 'GLOSSARY.md', format: 'table', module: undefined } }),
    ).not.toThrow();
  });
});
