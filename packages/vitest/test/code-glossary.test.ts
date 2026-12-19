import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { startVitest, type Vitest } from 'vitest/node';
import { nestedCoverage } from './nested-coverage.ts';
import { given } from '../src/plugin.ts';
import { type GivenOptions, GivenReporter } from '../src/reporter.ts';
import { readReport } from '../../../test/golden.ts';
import { runner } from './run-fixtures.ts';

// This file starts Vitest runs of its own, which a slow CI runner can keep past the default limits:
// 5 seconds for a test, 10 for a hook.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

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

async function run(root: string, reporter: GivenReporter, watch = false): Promise<void> {
  vitest = await startVitest(
    [],
    {
      watch,
      config: false,
      root,
      include: ['*.test.ts'],
      reporters: [reporter],
      runner,
      ...nestedCoverage(),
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
}

/** Reporter options writing into `root`'s reports/, with `language.ts` as the glossary. */
function options(root: string): GivenOptions {
  return { output: join(root, 'reports'), glossary: { module: 'language.ts' } };
}

describe('a code glossary', () => {
  test(
    'A code glossary is in the report, with its kinds, definitions, sections and sources',
    scenario(),
    async () => {
      Given`a ${Gj['Code glossary'].l} declaring the actor Guest, and the work object Room in the ${Gj['Glossary section'].l} Booking`;
      const root = project(
        language(`export const Room = pg.section('Booking').workObject('Room');`),
      );
      When`a run whose ${Gj.Step.l} names Guest writes its ${Gj.Report.l}`;
      await run(root, new GivenReporter(options(root)));
      const report = readReport(join(root, 'reports'));
      Then`the ${Gj.Report.l} holds each ${Gj.Term.l} with its kind, definition, section and the line that declared it`;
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
      Then`the ${Gj.Step.l}'s ${Gj['Term ref'].l} resolves to Guest`;
      expect(report.scenarios[0]?.steps[0]?.narration.parts[0]).toEqual({
        term_id: 'guest',
        display: 'Guest',
      });
    },
  );

  test('is read afresh when watch mode reruns after the module changes', async () => {
    const root = project(language(''));
    await run(root, new GivenReporter(options(root)), true);
    writeFileSync(
      join(root, 'language.ts'),
      language(`export const Room = pg.workObject('Room');`),
    );
    // The watcher reruns the scenario that imports the module, and its report has the new term.
    await expect
      .poll(() => readReport(join(root, 'reports')).glossary?.terms.map((t) => t.id), {
        timeout: 15_000,
      })
      .toEqual(['guest', 'room']);
  });

  test.for<[string, string, string | RegExp]>([
    [
      'exporting no glossary',
      `export const nothing = 1;\n`,
      'Given.js: language.ts exports no glossary(); export const pg = glossary();',
    ],
    [
      'that throws',
      language(`throw new Error('broken language');`),
      'Given.js: cannot load the glossary module language.ts: broken language',
    ],
    [
      'whose declaration is refused',
      language(`pg.actor('Guest', 'Someone else.');`),
      /^Given\.js: term 'Guest' \(id 'guest'\) conflicts with /,
    ],
  ])('a module %s fails the run with its message', async ([, languageModule, message]) => {
    const root = project(languageModule, plainSteps);
    const reporter = new CapturingReporter(options(root));
    await run(root, reporter);
    expect(reporter.errors).toEqual([
      typeof message === 'string' ? message : expect.stringMatching(message),
    ]);
    expect(reporter.written).toBeNull();
    expect(process.exitCode).toBe(1);
  });

  test('the plugin refuses a Markdown file and a code module together', () => {
    expect(() =>
      given({ glossary: { file: 'GLOSSARY.md', format: 'table', module: 'language.ts' } }),
    ).toThrow('the glossary option takes a Markdown file or a code module, not both.');
  });

  test('the reporter refuses a Markdown file and a code module together', () => {
    expect(
      () =>
        new GivenReporter({
          glossary: { file: 'GLOSSARY.md', format: 'table', module: 'language.ts' },
        }),
    ).toThrow('the glossary option takes a Markdown file or a code module, not both.');
  });

  test('the plugin takes a module left undefined as none', () => {
    expect(() =>
      given({ glossary: { file: 'GLOSSARY.md', format: 'table', module: undefined } }),
    ).not.toThrow();
  });
});
