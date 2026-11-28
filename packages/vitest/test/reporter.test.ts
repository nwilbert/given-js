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
      'outcomes.test.ts > rows > Paying $euros': ['passed', null],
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

  test('two scenarios running at once in one worker both fail, naming test.concurrent', async () => {
    const concurrent = await report(['concurrent.test.ts']);
    expect(
      concurrent.scenarios.map((s) => [
        s.id,
        s.status,
        s.error?.message.includes('test.concurrent'),
      ]),
    ).toEqual([
      ['concurrent.test.ts > runs first', 'error', true],
      ['concurrent.test.ts > starts while the first runs', 'error', true],
    ]);
  });

  test('a refused grouping fails the run and writes no report', async () => {
    const modules = await runFixtures('runner', ['refused.test.ts'], { runner });
    const output = outputDir();
    const reporter = new GivenReporter({ output });
    const errors: string[] = [];
    const root = fileURLToPath(new URL('fixtures/runner/', import.meta.url));
    const logger = { error: (m: string) => errors.push(m), warn: () => undefined };
    reporter.onInit({ config: { root, config: undefined }, version: '5.1.2', logger } as never);
    const previous = process.exitCode;
    try {
      reporter.onTestRunEnd(modules);
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = previous;
    }
    expect(errors.join(' ')).toContain(
      "'order.total' in 'refused.test.ts > Refused $euros' varies across cases",
    );
    expect(reporter.written).toBeNull();
    expect(existsSync(join(output, 'report.json'))).toBe(false);
  });

  test('renders the requested formats, warning when it cannot', async () => {
    vi.stubEnv('GIVEN_REPORT_COMMAND', 'given-js-no-such-command');
    const modules = await runFixtures('runner', ['outcomes.test.ts'], { runner });
    const reporter = new GivenReporter({ output: outputDir(), formats: ['md'] });
    const warnings: string[] = [];
    const root = fileURLToPath(new URL('fixtures/runner/', import.meta.url));
    const logger = { error: () => undefined, warn: (m: string) => warnings.push(m) };
    reporter.onInit({ config: { root, config: undefined }, version: '5.1.2', logger } as never);
    reporter.onTestRunEnd(modules);
    expect(reporter.written).not.toBeNull();
    expect(warnings.join(' ')).toContain('could not render the md report');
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
    return { plugin, test: config.test as { runner: string; reporters?: unknown } };
  }

  /** What Vitest hands configureVitest: the resolved reporters, after the CLI's. */
  function resolveReporters(plugin: ReturnType<typeof given>, reporters: unknown[]): unknown[] {
    const configureVitest = plugin.configureVitest as unknown as (c: {
      vitest: { config: { reporters: unknown[] } };
    }) => void;
    const vitest = { config: { reporters } };
    configureVitest({ vitest });
    configureVitest({ vitest });
    return vitest.config.reporters;
  }

  afterEach(() => {
    delete process.env.GIVEN_BASE_RUNNER;
  });

  test('installs the runner', () => {
    const { test } = configure({});
    expect(test.runner.replaceAll('\\', '/')).toMatch(/\/src\/runner\.ts$/);
    expect(process.env.GIVEN_BASE_RUNNER).toBeUndefined();
  });

  test('keeps a configured runner as the base', () => {
    const root = resolve('project-root');
    configure({ runner: './custom-runner.ts' }, root);
    expect(process.env.GIVEN_BASE_RUNNER).toBe(join(root, 'custom-runner.ts'));
  });

  test('hands the workers the glossary, its file resolved against the root', () => {
    const root = resolve('project-root');
    const config = { root, test: {} };
    const plugin = given({
      glossary: { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' },
    });
    (plugin.config as unknown as (c: typeof config) => void)(config);
    expect(JSON.parse(process.env.GIVEN_GLOSSARY ?? '{}')).toEqual({
      file: join(root, 'GLOSSARY.md'),
      format: 'table',
      avoidColumn: 'Avoid',
    });
    delete process.env.GIVEN_GLOSSARY;
  });

  test('adds its reporter once beside the resolved ones, those of a --reporter flag included', () => {
    const { plugin, test } = configure({ reporters: ['verbose'] });
    expect(test.reporters).toEqual(['verbose']);
    const reporters = resolveReporters(plugin, [['dot', {}]]);
    expect(reporters[0]).toEqual(['dot', {}]);
    expect(reporters[1]).toBeInstanceOf(GivenReporter);
    expect(reporters).toHaveLength(2);
  });
});
