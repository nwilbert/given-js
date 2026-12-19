import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { oneProjectError, projectDir, reportDir } from '../src/projects.ts';
import { runNode } from '../../../test/golden.ts';
import { vitestCli } from './run-vitest.ts';

const fixture = fileURLToPath(new URL('fixtures/projects/', import.meta.url));
const benchFixture = fileURLToPath(new URL('fixtures/bench/', import.meta.url));
const oneRecording = fileURLToPath(new URL('fixtures/one-recording/', import.meta.url));

function temp(): string {
  return mkdtempSync(join(tmpdir(), 'given-projects-'));
}

/** Runs the fixture's two projects through the Vitest CLI, with `args` added. */
async function run(...args: string[]) {
  const output = temp();
  const exit = await runNode(fixture, vitestCli('run', '--reporter=dot', ...args), {
    GIVEN_OUTPUT: output,
  });
  return { output, ...exit };
}

/** Runs one project into a blob in `blobs`, as a CI job per project would. */
async function blob(project: string, blobs: string): Promise<void> {
  const { code, stderr } = await runNode(
    fixture,
    vitestCli(
      'run',
      '--project',
      project,
      '--reporter=blob',
      `--outputFile=${join(blobs, `${project}.json`)}`,
    ),
    { GIVEN_OUTPUT: temp() },
  );
  if (code !== 0) throw new Error(`Vitest exited with ${String(code)}: ${stderr}`);
}

function scenarioIds(file: string): string[] {
  const report = JSON.parse(readFileSync(file, 'utf8')) as { scenarios: { id: string }[] };
  return report.scenarios.map((s) => s.id);
}

describe('a config with several projects', () => {
  test('fails to start without --project, naming them', { timeout: 60_000 }, async () => {
    const { code, stderr, output } = await run();
    expect(code).not.toBe(0);
    expect(stderr).toContain(
      'this config has the projects unit and browserish. Given.js records one project per run: pick one with vitest --project <name>.',
    );
    expect(existsSync(join(output, 'report.json'))).toBe(false);
  });

  test(
    'with --project, writes that project alone into a directory named after it',
    { timeout: 60_000 },
    async () => {
      const { code, output } = await run('--project', 'unit');
      expect(code).toBe(0);
      expect(scenarioIds(join(output, 'unit', 'report.json'))).toEqual([
        'test/fixtures/projects/unit.test.ts > Buying a coffee',
      ]);
      expect(existsSync(join(output, 'report.json'))).toBe(false);
    },
  );
});

test(
  'A Vitest project without the plugin runs beside one with it, which alone records',
  { timeout: 60_000, ...scenario() },
  async () => {
    Given`a config with two Vitest ${Gj.Project.l.s}, the ${Gj.Plugin.l} in only one of them`;
    const config = oneRecording;
    const output = temp();
    When`\`vitest run\` runs them both`;
    const { code, stderr } = await runNode(config, vitestCli('run', '--reporter=dot'), {
      GIVEN_OUTPUT: output,
    });
    Then`the run passes`;
    expect(stderr).not.toContain('Given.js');
    expect(code).toBe(0);
    Then`the ${Gj.Project.l} with the ${Gj.Plugin.l} alone writes a ${Gj.Report.l}`;
    expect(scenarioIds(join(output, 'narrated', 'report.json'))).toEqual([
      'test/fixtures/one-recording/narrated.test.ts > Buying a coffee',
    ]);
    expect(existsSync(join(output, 'plain'))).toBe(false);
  },
);

describe('merged blobs of a config with several projects', () => {
  test(
    'with --project, write that project alone, whatever other projects the blobs hold',
    { timeout: 120_000 },
    async () => {
      const blobs = temp();
      await blob('unit', blobs);
      await blob('browserish', blobs);
      const { code, output } = await run('--merge-reports', blobs, '--project', 'unit');
      expect(code).toBe(0);
      expect(scenarioIds(join(output, 'unit', 'report.json'))).toEqual([
        'test/fixtures/projects/unit.test.ts > Buying a coffee',
      ]);
    },
  );

  test(
    'holding no file of the selected project, write no report and say so',
    { timeout: 120_000 },
    async () => {
      const blobs = temp();
      await blob('unit', blobs);
      const { output, stdout, stderr } = await run(
        '--merge-reports',
        blobs,
        '--project',
        'browserish',
      );
      expect(existsSync(join(output, 'browserish', 'report.json'))).toBe(false);
      expect(stdout + stderr).toContain(
        'Given.js: no test file ran in the project browserish, so no report is written.',
      );
    },
  );
});

test(
  'benchmarks, which Vitest runs as a project of its own, leave one project to record',
  { timeout: 60_000 },
  async () => {
    const output = temp();
    const { code, stderr } = await runNode(benchFixture, vitestCli('run', '--reporter=dot'), {
      GIVEN_OUTPUT: output,
    });
    expect(stderr).not.toContain('Given.js');
    expect(code).toBe(0);
    expect(scenarioIds(join(output, 'report.json'))).toEqual([
      'test/fixtures/bench/brew.test.ts > Buying a coffee',
    ]);
  },
);

describe('reportDir', () => {
  test.for([
    ['a config with projects', { projects: [{}, {}], browser: {} }, 'unit'],
    ['a config with one project', { projects: [{}], browser: {} }, 'unit'],
    ['a config without projects', { browser: {} }, ''],
    ['two browser instances', { browser: { instances: [{}, {}] } }, 'unit'],
    ['one browser instance', { browser: { instances: [{}] } }, ''],
  ] as const)('%s: %j', ([, config, dir]) => {
    expect(reportDir(config, 'unit')).toBe(dir);
  });

  test('makes the name a plain directory name', () => {
    expect(reportDir({ projects: [{}], browser: {} }, 'a/b')).toBe('a%2Fb');
  });
});

describe('projectDir', () => {
  test.for([
    ['unit', 'unit'],
    ['browser (chromium)', 'browser (chromium)'],
    ['größe', 'größe'],
    ['a/b', 'a%2Fb'],
    ['a\\b:c*', 'a%5Cb%3Ac%2A'],
    ['100%', '100%25'],
    ['..', '%2E%2E'],
    ['.hidden', '%2Ehidden'],
    ['trailing ', 'trailing%20'],
    ['con', '%63on'],
    ['NUL.json', '%4EUL.json'],
  ] as const)('%s is %s', ([name, dir]) => {
    expect(projectDir(name)).toBe(dir);
  });

  test('gives names that differ only in what a file name cannot hold directories of their own', () => {
    const names = ['unit/node', 'unit node', 'unit-node', 'unit:node', 'unit%2Fnode'];
    expect(new Set(names.map(projectDir)).size).toBe(names.length);
  });
});

test('oneProjectError lists three projects', () => {
  expect(oneProjectError(['a', 'b', 'c']).message).toContain('the projects a, b and c.');
});

test('oneProjectError shows an unnamed project as such', () => {
  expect(oneProjectError(['', 'e2e']).message).toContain('the projects (unnamed) and e2e.');
});
