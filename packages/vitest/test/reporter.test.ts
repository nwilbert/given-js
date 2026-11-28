import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import type { Report } from '@given-js/core';
import { validateReport } from '../../core/test/validate.ts';
import { given } from '../src/plugin.ts';
import { GivenReporter } from '../src/reporter.ts';
import { runFixtures } from './run-fixtures.ts';

const runner = fileURLToPath(new URL('../src/runner.ts', import.meta.url));

function outputDir(): string {
  return join(mkdtempSync(join(tmpdir(), 'given-')), 'reports');
}

async function report(files: string[]): Promise<Report> {
  const output = outputDir();
  await runFixtures('runner', files, { runner, reporters: [new GivenReporter({ output })] });
  return JSON.parse(readFileSync(join(output, 'report.json'), 'utf8')) as Report;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the reporter', () => {
  let written: Report;

  beforeAll(async () => {
    written = await report(['outcomes.test.ts', 'statuses.test.ts']);
  });

  test('writes a schema-valid report', () => {
    expect(validateReport(written)).toEqual([]);
  });

  test('maps each outcome to a status', () => {
    const status = Object.fromEntries(
      written.scenarios.map((s) => [s.case_identity?.node_id ?? s.id, [s.status, s.reason]]),
    );
    expect(status).toMatchObject({
      'outcomes.test.ts > passes': ['passed', null],
      'outcomes.test.ts > a failing beforeEach > never starts': ['error', null],
      'outcomes.test.ts > a failing afterEach > passes, then its teardown fails': ['error', null],
      'outcomes.test.ts > fails in its body': ['failed', null],
      'outcomes.test.ts > passes on its retry': ['passed', null],
      'outcomes.test.ts > rows > Paying 1 [a-euro-short]': ['passed', null],
      'statuses.test.ts > expected to fail, and fails': ['xfailed', null],
      'statuses.test.ts > expected to fail, but passes': ['failed', null],
      'statuses.test.ts > skipped': ['skipped', null],
      'statuses.test.ts > to do': ['skipped', 'todo'],
      'statuses.test.ts > skips itself': ['skipped', 'not today'],
      'statuses.test.ts > a failing beforeAll > never runs': ['error', null],
    });
  });

  test('leaves out tests without scenario', () => {
    expect(written.scenarios.map((s) => s.id)).not.toContain('outcomes.test.ts > not a scenario');
  });

  test('records the error of a failed scenario', () => {
    const failed = written.scenarios.find((s) => s.id === 'outcomes.test.ts > fails in its body');
    expect(failed?.error?.message).toBe('sold out');
    expect(failed?.error?.frames.at(-1)).toMatchObject({
      path: 'outcomes.test.ts',
      is_internal: false,
    });
    const hook = written.scenarios.find((s) => s.id.endsWith('a failing beforeAll > never runs'));
    expect(hook?.error?.message).toBe('database down');
  });

  test('writes nothing without an output', async () => {
    vi.stubEnv('GIVEN_OUTPUT', '');
    const reporter = new GivenReporter({});
    await runFixtures('runner', ['outcomes.test.ts'], { runner, reporters: [reporter] });
    expect(reporter.written).toBeNull();
  });

  test('takes the output from GIVEN_OUTPUT', async () => {
    const output = outputDir();
    vi.stubEnv('GIVEN_OUTPUT', output);
    await runFixtures('runner', ['outcomes.test.ts'], {
      runner,
      reporters: [new GivenReporter({})],
    });
    expect(existsSync(join(output, 'report.json'))).toBe(true);
  });
});

describe('the plugin', () => {
  function configure(test: Record<string, unknown>, root = process.cwd()) {
    const config = { root, test };
    const plugin = given({ output: 'reports/given' });
    (plugin.config as unknown as (c: typeof config) => void)(config);
    return config.test as { runner: string; reporters: unknown[] };
  }

  afterEach(() => {
    delete process.env.GIVEN_BASE_RUNNER;
  });

  test('installs the runner and adds the reporter beside the default one', () => {
    const test = configure({});
    expect(test.runner.replaceAll('\\', '/')).toMatch(/\/src\/runner\.ts$/);
    expect(test.reporters[0]).toBe('default');
    expect(test.reporters[1]).toBeInstanceOf(GivenReporter);
    expect(process.env.GIVEN_BASE_RUNNER).toBeUndefined();
  });

  test('keeps a configured runner as the base and the configured reporters', () => {
    const root = resolve('project-root');
    const test = configure({ runner: './custom-runner.ts', reporters: ['verbose'] }, root);
    expect(process.env.GIVEN_BASE_RUNNER).toBe(join(root, 'custom-runner.ts'));
    expect(test.reporters[0]).toBe('verbose');
    expect(test.reporters[1]).toBeInstanceOf(GivenReporter);
  });
});
