import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  expectTypeOf,
  type ProvidedContext,
  test,
  vi,
} from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import type { Report } from '@given-js/core/adapter';
import type { TestModule } from 'vitest/node';
import { validateReport } from '../../../test/validate.ts';
import { given } from '../src/plugin.ts';
import { RUNNER } from '../src/projects.ts';
import { type GivenOptions, GivenReporter } from '../src/reporter.ts';
import { readReport } from '../../../test/golden.ts';
import { runFixtures, runner, sharedRuns } from './run-fixtures.ts';

// This file starts Vitest runs of its own, which a slow CI runner can keep past the default limits:
// 5 seconds for a test, 10 for a hook.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

function outputDir(): string {
  return join(mkdtempSync(join(tmpdir(), 'given-')), 'reports');
}

async function report(files: string[]): Promise<Report> {
  const output = outputDir();
  await runFixtures('runner', files, { runner, reporters: [new GivenReporter({ output })] });
  return readReport(output);
}

/** Ends a run on a reporter outside Vitest, collecting what it logs. */
async function endRun(reporter: GivenReporter, modules: TestModule[]) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const logs: string[] = [];
  const root = fileURLToPath(new URL('fixtures/runner/', import.meta.url));
  const logger = {
    error: (m: string) => errors.push(m),
    warn: (m: string) => warnings.push(m),
    log: (m: string) => logs.push(m),
  };
  const projects = [...new Set(modules.map((m) => m.project))];
  const config = { root, config: undefined, browser: {}, reporters: [] };
  reporter.onInit({ config, projects, version: '5.1.2', logger } as never);
  await reporter.onTestRunEnd(modules);
  return { errors, warnings, logs };
}

/** Ends a run that must fail without a report, returning what the reporter logged as errors. */
async function refusedRun(modules: TestModule[]): Promise<string> {
  const output = outputDir();
  const reporter = new GivenReporter({ output });
  const previous = process.exitCode;
  try {
    const { errors } = await endRun(reporter, modules);
    expect(process.exitCode).toBe(1);
    expect(reporter.written).toBeNull();
    expect(existsSync(join(output, 'report.json'))).toBe(false);
    return errors.join('\n');
  } finally {
    process.exitCode = previous;
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the narration lint', () => {
  let modules: TestModule[];

  beforeAll(async () => {
    vi.stubEnv('GIVEN_STEP_SITES', '1');
    modules = await runFixtures('runner', ['lint.test.ts'], { runner });
    vi.unstubAllEnvs();
  });

  /** Ends the run on a reporter with `lint`, keeping the exit code it set. */
  async function linted(lint: GivenOptions['lint']) {
    const reporter = new GivenReporter({ output: outputDir(), ...(lint ? { lint } : {}) });
    const previous = process.exitCode;
    process.exitCode = undefined;
    try {
      const { logs } = await endRun(reporter, modules);
      return { logs, exitCode: process.exitCode, written: reporter.written };
    } finally {
      process.exitCode = previous;
    }
  }

  test(
    'An error finding fails the Vitest run, which still writes its report',
    scenario(),
    async () => {
      Given`a passed ${gj.scenario} without a When ${gj.step}, and \`missing-phase\` set to error`;
      const lint = { enabled: true, rules: { 'missing-phase': 'error' } } as const;
      When`the ${gj.reporter} ends the run`;
      const { logs, exitCode, written } = await linted(lint);
      Then`it prints the ${gj.lintFinding}`;
      expect(logs).toEqual([
        'Given.js: narration lint (1 finding, 1 error)',
        'ERROR missing-phase  lint.test.ts > serves without being asked  missing: When (lint.test.ts:4)',
      ]);
      Then`it writes the ${gj.report}`;
      expect(written).not.toBeNull();
      Then`the run fails`;
      expect(exitCode).toBe(1);
    },
  );

  test('a warning prints and leaves the run passing; off, nothing prints', async () => {
    const warned = await linted({ enabled: true });
    expect(warned.logs[0]).toBe('Given.js: narration lint (1 finding, 0 errors)');
    expect(warned.exitCode).toBeUndefined();
    expect((await linted(undefined)).logs).toEqual([]);
  });

  test('the workers keep each step’s call site while it is on', () => {
    const [testCase] = modules[0]?.children.allTests() ?? [];
    const steps = testCase?.meta().givenResult?.recorded?.steps ?? [];
    expect(steps.map((step) => step.site?.line)).toEqual([5, 6]);
  });

  test('an unknown rule fails as the reporter is built', () => {
    expect(() => new GivenReporter({ lint: { rules: { nope: 'warn' } as never } })).toThrow(
      "unknown rule 'nope'",
    );
  });
});

describe('the reporter', () => {
  /** The report of a run of runner fixture files, written once however many tests read it. */
  const reported = sharedRuns(report);
  let written: Report;

  beforeAll(async () => {
    written = await reported(['outcomes.test.ts', 'statuses.test.ts']);
  });

  test('writes a schema-valid report', () => {
    expect(validateReport(written)).toEqual([]);
  });

  test('The reporter gives each outcome the status pytest-given names', scenario(), async () => {
    Given`${gj.scenario.s} that pass, fail, fail in a hook, are skipped, to do, or \`test.fails\``;
    const files = ['outcomes.test.ts', 'statuses.test.ts'];
    When`the ${gj.reporter} has built the ${gj.report} of their run`;
    const report = await reported(files);
    const status = Object.fromEntries(
      report.scenarios.map((s) => [s.case_identity?.node_id ?? s.id, [s.status, s.reason]]),
    );
    Then`each has the ${gj.status} pytest-given names: passed, failed, error, skipped or xfailed`;
    expect(status).toMatchObject({
      'outcomes.test.ts > passes': ['passed', null],
      'outcomes.test.ts > a failing beforeEach > never starts': ['error', null],
      'outcomes.test.ts > a failing afterEach > passes, then its teardown fails': ['error', null],
      'outcomes.test.ts > fails in its body': ['failed', null],
      'outcomes.test.ts > passes on its retry': ['passed', null],
      'outcomes.test.ts > rows > Paying $euros': ['passed', null],
      'statuses.test.ts > expected to fail, and fails': ['xfailed', null],
      'statuses.test.ts > skipped': ['skipped', null],
      'statuses.test.ts > a failing beforeAll > never runs': ['error', null],
    });
    Then`a \`test.fails\` that passes is failed`;
    expect(status['statuses.test.ts > expected to fail, but passes']).toEqual(['failed', null]);
    Then`a todo, and a skip with a note, keep their reason`;
    expect(status).toMatchObject({
      'statuses.test.ts > to do': ['skipped', 'todo'],
      'statuses.test.ts > skips itself': ['skipped', 'not today'],
    });
  });

  test(
    'A scenario whose body passed is an error when a hook fails, even softly',
    scenario(),
    async () => {
      Given`${gj.scenario.s} with a \`beforeEach\` that fails softly, or an \`afterEach\` that fails`;
      const files = ['hook-failures.test.ts'];
      When`the ${gj.reporter} has built the ${gj.report} of their run`;
      const report = await reported(files);
      const status = Object.fromEntries(
        report.scenarios.map((s) => [s.id.replace('hook-failures.test.ts > ', ''), s.status]),
      );
      Then`one whose body passes has the ${gj.status} error, a \`test.fails\` too`;
      expect(status).toMatchObject({
        'a soft failure in beforeEach > passes': 'error',
        'a soft failure in beforeEach > expected to fail, but passes': 'error',
        'a failing afterEach > passes': 'error',
        'a failing afterEach > expected to fail, but passes': 'error',
      });
      Then`one whose body fails is failed, or xfailed as a \`test.fails\``;
      expect(status).toMatchObject({
        'a soft failure in beforeEach > fails': 'failed',
        'a soft failure in beforeEach > expected to fail, and fails': 'xfailed',
        'a failing afterEach > fails': 'failed',
        'a failing afterEach > expected to fail, and fails': 'xfailed',
      });
    },
  );

  test('blames a failed hook only for the tests it kept from running', async () => {
    const hooks = await report(['hook-skips.test.ts']);
    expect(hooks.scenarios.map((s) => [s.id, s.status, s.error?.message ?? null])).toEqual([
      ['hook-skips.test.ts > passes', 'passed', null],
      ['hook-skips.test.ts > skipped', 'skipped', null],
      ['hook-skips.test.ts > to do', 'skipped', null],
      ['hook-skips.test.ts > skips itself', 'skipped', null],
      ['hook-skips.test.ts > a skipped block > never runs', 'skipped', null],
      ['hook-skips.test.ts > a failing beforeAll > never runs', 'error', 'database down'],
      ['hook-skips.test.ts > a failing beforeAll > skipped anyway', 'skipped', null],
      [
        'hook-skips.test.ts > a failing beforeAll > a nested block > never runs either',
        'error',
        'database down',
      ],
    ]);
  });

  test('where no case passed, shows the steps of one whose setup did', async () => {
    const { scenarios } = await reported(['cyclic-cause.test.ts', 'setup-stops.test.ts']);
    const paying = scenarios.find((s) => s.source?.relpath === 'setup-stops.test.ts');
    expect(paying?.parameters?.cases.map((c) => c.status)).toEqual(['error', 'failed']);
    expect(paying?.steps.map((s) => s.narration.text)).toEqual(['an open shop', 'I pay {euros} €']);
  });

  test('reports an error whose cause leads back to itself', async () => {
    const { scenarios } = await reported(['cyclic-cause.test.ts', 'setup-stops.test.ts']);
    const cyclic = scenarios.find((s) => s.source?.relpath === 'cyclic-cause.test.ts');
    expect(cyclic?.error?.message).toBe('sold out');
  });

  test('A test without `scenario()` stays out of the report', scenario(), async () => {
    Given`a test with ${gj.stepLine.s}, but without \`scenario()\` among its options`;
    const files = ['outcomes.test.ts', 'statuses.test.ts'];
    When`the ${gj.reporter} has built the ${gj.report} of its run`;
    const report = await reported(files);
    Then`the ${gj.report} holds no ${gj.scenario} of it, beside the ones of the tests with \`scenario()\``;
    const ids = report.scenarios.map((s) => s.id);
    expect(ids).not.toContain('outcomes.test.ts > not a scenario');
    expect(ids).toContain('outcomes.test.ts > passes');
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

  test('a refused grouping fails the run and writes no report', async () => {
    const modules = await runFixtures('runner', ['refused.test.ts'], { runner });
    expect(await refusedRun(modules)).toContain(
      "'order.total' in 'refused.test.ts > Refused $euros' varies across cases",
    );
  });

  // As a bare pytest fails on one: whether a report is written does not decide what it may say.
  test('a refused grouping fails a run without an output too', async () => {
    vi.stubEnv('GIVEN_OUTPUT', '');
    const modules = await runFixtures('runner', ['refused.test.ts'], { runner });
    const previous = process.exitCode;
    try {
      const { errors } = await endRun(new GivenReporter({}), modules);
      expect(process.exitCode).toBe(1);
      expect(errors.join('\n')).toContain("'order.total' in 'refused.test.ts > Refused $euros'");
    } finally {
      process.exitCode = previous;
    }
  });

  test('fails a run that had no start, as --merge-reports has, on an unreadable glossary', async () => {
    const modules = await runFixtures('runner', ['outcomes.test.ts'], { runner });
    const glossary = { file: 'no-such/GLOSSARY.md', format: 'table' } as const;
    const reporter = new GivenReporter({ output: outputDir(), glossary });
    const previous = process.exitCode;
    try {
      const { errors } = await endRun(reporter, modules);
      expect(process.exitCode).toBe(1);
      expect(errors.join('\n')).toContain('glossary file not found');
      expect(reporter.written).toBeNull();
    } finally {
      process.exitCode = previous;
    }
  });

  test('renders the requested formats, warning when it cannot', async () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', 'given-js-no-such-command');
    const modules = await runFixtures('runner', ['outcomes.test.ts'], { runner });
    const reporter = new GivenReporter({ output: outputDir(), formats: ['md'] });
    const { warnings } = await endRun(reporter, modules);
    expect(reporter.written).not.toBeNull();
    expect(warnings.join(' ')).toContain('could not render the md report');
  });

  test('writes nothing without an output', async () => {
    vi.stubEnv('GIVEN_OUTPUT', '');
    const modules = await runFixtures('runner', ['outcomes.test.ts'], { runner });
    const reporter = new GivenReporter({});
    const { errors } = await endRun(reporter, modules);
    expect(errors).toEqual([]);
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

describe('the reporter at the edges of a run', () => {
  const root = fileURLToPath(new URL('fixtures/runner/', import.meta.url));
  const unit = { name: 'unit', config: { benchmark: { enabled: false }, runner: RUNNER } };

  /** A reporter on a Vitest of `projects`, outside Vitest, and what it logs as warnings. */
  function onVitest(options: GivenOptions, projects: unknown[], extra: object = {}) {
    const reporter = new GivenReporter(options);
    const warnings: string[] = [];
    const logger = { error: () => undefined, warn: (m: string) => warnings.push(m) };
    const config = { root, config: undefined, browser: {}, reporters: [] };
    reporter.onInit({ config, projects, version: '5.1.2', logger, ...extra } as never);
    return { reporter, warnings };
  }

  test('does nothing before Vitest hands it the run', async () => {
    const reporter = new GivenReporter({ output: outputDir() });
    reporter.onTestRunStart();
    await reporter.onTestRunEnd([]);
    expect(reporter.written).toBeNull();
  });

  test('writes nothing when every project is a benchmark', async () => {
    const bench = { name: 'bench', config: { benchmark: { enabled: true } } };
    const { reporter } = onVitest({ output: outputDir() }, [bench]);
    await reporter.onTestRunEnd([]);
    expect(reporter.written).toBeNull();
  });

  test('leaves the report of a shard to --merge-reports', async () => {
    const modules = await runFixtures('runner', ['outcomes.test.ts'], { runner });
    const projects = [...new Set(modules.map((m) => m.project))];
    const config = { root, config: undefined, browser: {}, shard: { index: 1, count: 2 } };
    const { reporter, warnings } = onVitest({ output: outputDir() }, projects, { config });
    await reporter.onTestRunEnd(modules);
    expect(reporter.written).toBeNull();
    expect(warnings).toEqual([]);
  });

  test("warns, writing nothing, when the run holds only another project's files", async () => {
    const modules = await runFixtures('runner', ['outcomes.test.ts'], { runner });
    const { reporter, warnings } = onVitest({ output: outputDir() }, [unit]);
    await reporter.onTestRunEnd(modules);
    expect(reporter.written).toBeNull();
    expect(warnings).toEqual([
      'Given.js: no test file ran in the project unit, so no report is written.',
    ]);
  });

  test(
    'The report orders its scenarios by test file, whichever finished first',
    scenario(),
    async () => {
      Given`two test files, \`outcomes.test.ts\` and \`statuses.test.ts\``;
      const modules = await runFixtures('runner', ['outcomes.test.ts', 'statuses.test.ts'], {
        runner,
      });
      When`Vitest hands them to the ${gj.reporter} with \`statuses.test.ts\` first`;
      const reversed = [...modules].sort((a, b) => b.moduleId.localeCompare(a.moduleId));
      const output = outputDir();
      await endRun(new GivenReporter({ output }), reversed);
      Then`the ${gj.report} holds the ${gj.scenario.s} of \`outcomes.test.ts\` first`;
      const files = readReport(output).scenarios.map((s) => s.id.split(' > ')[0]);
      expect(files.indexOf('statuses.test.ts')).toBeGreaterThan(
        files.lastIndexOf('outcomes.test.ts'),
      );
    },
  );

  test("logs the report's warnings", async () => {
    const modules = await runFixtures('runner', ['twice.test.ts'], { runner });
    const { warnings } = await endRun(new GivenReporter({ output: outputDir() }), modules);
    expect(warnings).toEqual([
      'Given.js: "twice.test.ts > Paying" is declared 2 times in one block; the later one reports as "Paying (2)".',
    ]);
  });

  test('reports a test that a bail kept from running as skipped', async () => {
    const output = outputDir();
    await runFixtures('runner', ['bail.test.ts'], {
      runner,
      bail: 1,
      reporters: [new GivenReporter({ output })],
    });
    expect(readReport(output).scenarios.map((s) => [s.id, s.status, s.error])).toEqual([
      ['bail.test.ts > fails first', 'failed', expect.objectContaining({ message: 'jammed' })],
      ['bail.test.ts > never reached', 'skipped', null],
    ]);
  });

  test('throws a fault that is no refusal', async () => {
    const exports = {
      get pg(): never {
        throw new TypeError('a broken getter');
      },
    };
    const options = { output: outputDir(), glossary: { module: 'language.ts' } };
    const { reporter } = onVitest(options, [unit], { import: () => Promise.resolve(exports) });
    await expect(reporter.onTestRunEnd([])).rejects.toThrow(TypeError);
  });
});

describe('a mistake Given.js refuses in a worker fails the run and writes no report', () => {
  test('in a test.fails test, which Vitest counts as passed', async () => {
    const modules = await runFixtures('runner', ['refused-steps.test.ts'], { runner });
    const errors = await refusedRun(modules);
    expect(errors).toContain('the step "a **${flavor}** coffee" puts ${flavor} in bold');
    expect(errors).toContain('(refused-steps.test.ts > a refused step it expected to fail)');
    expect(errors).toContain('attach() needs an open step');
  });

  test('A step whose text is no string fails the run', scenario(), async () => {
    Given`a ${gj.scenario} in untyped code that calls \`Given\` with a number`;
    const files = ['mistyped-text.test.ts'];
    When`the ${gj.reporter} ends its run`;
    const errors = await refusedRun(await runFixtures('runner', files, { runner }));
    Then`the refusal says what a ${gj.step}'s text is, and names the test`;
    expect(errors).toContain(
      "a step's text is a template or a string, as in Given`a guest`; got 42.",
    );
    expect(errors).toContain('(mistyped-text.test.ts > narrates a number)');
  });

  test(
    'A concurrent scenario fails the run, though nothing runs beside it',
    scenario(),
    async () => {
      Given`a ${gj.scenario} in \`test.concurrent\`, and one alone in a \`describe.concurrent\``;
      const files = ['concurrent.test.ts'];
      When`the ${gj.reporter} ends their run`;
      const errors = await refusedRun(await runFixtures('runner', files, { runner }));
      Then`the refusal names both, and says how to run them one at a time`;
      for (const name of ['in test.concurrent', 'a concurrent block > alone in it']) {
        expect(errors).toContain(
          `scenario "${name}" is concurrent, and Given.js records one test at a time per worker. Set concurrent: false on it and on the describes around it.`,
        );
      }
      Then`one with \`concurrent: false\` is not refused`;
      expect(errors).not.toContain('opted out');
    },
  );

  test('in a hook that a block runs', async () => {
    const modules = await runFixtures('runner', ['refused-hook.test.ts'], { runner });
    expect(await refusedRun(modules)).toContain(
      'a step ("a cleaned machine") in an aroundEach or afterAll hook',
    );
  });

  test('while Vitest collects a file', async () => {
    const modules = await runFixtures('rows', ['forgot.test.ts'], { runner });
    expect(await refusedRun(modules)).toContain('name the rows of this test.for(…)');
  });
});

describe('the plugin', () => {
  interface ResolvedProject {
    root: string;
    runner?: string;
    benchmark?: { enabled: boolean };
  }

  /** Runs the plugin's hooks as Vitest does: config on the user's config, then configureVitest. */
  function install(
    project: ResolvedProject,
    options: GivenOptions = {},
    reporters: unknown[] = [],
  ) {
    const plugin = given(options);
    const user: { test?: { server?: { deps?: { inline?: unknown } } } } = {};
    (plugin.config as unknown as (c: typeof user) => void)(user);
    const configureVitest = plugin.configureVitest as unknown as (c: {
      vitest: { config: { reporters: unknown[] }; projects: { config: ResolvedProject }[] };
      project: { config: ResolvedProject };
    }) => void;
    const config = { benchmark: { enabled: false }, ...project };
    const resolved = { config };
    configureVitest({ vitest: { config: { reporters }, projects: [resolved] }, project: resolved });
    return { user, config, reporters };
  }

  const root = resolve('project-root');

  afterEach(() => {
    for (const name of ['GIVEN_BASE_RUNNER', 'GIVEN_LOCALE', 'GIVEN_STEP_SITES']) {
      Reflect.deleteProperty(process.env, name);
    }
  });

  test('refuses a run that records more than one project', () => {
    // browserish as Vitest has configured it already, with Given.js's runner.
    const projects = ['unit', 'browserish'].map((name) => ({
      name,
      config: { root, benchmark: { enabled: false }, runner: name === 'unit' ? undefined : RUNNER },
    }));
    const configureVitest = given().configureVitest as unknown as (c: object) => void;
    expect(() => {
      configureVitest({ vitest: { config: { reporters: [] }, projects }, project: projects[0] });
    }).toThrow('this config has the projects unit and browserish.');
  });

  test('installs the runner', () => {
    process.env.GIVEN_BASE_RUNNER = 'left over from another Vitest';
    const { config } = install({ root });
    expect(config.runner?.replaceAll('\\', '/')).toMatch(/\/src\/runner\.ts$/);
    expect(process.env.GIVEN_BASE_RUNNER).toBeUndefined();
  });

  test('keeps the runner the project configured, as Vitest resolved it, as the base', () => {
    install({ root, runner: join(root, 'custom-runner.ts') });
    expect(process.env.GIVEN_BASE_RUNNER).toBe(join(root, 'custom-runner.ts'));
  });

  test('has Vite process its own package, so its runner shares the worker’s Vitest', () => {
    expect(install({ root }).user.test?.server?.deps?.inline).toEqual(['@given-js/vitest']);
  });

  test('has the workers keep step call sites while the lint is on, and clears it after', () => {
    install({ root }, { lint: { enabled: true } });
    expect(process.env.GIVEN_STEP_SITES).toBe('1');
    install({ root }, { lint: { enabled: false } });
    expect(process.env.GIVEN_STEP_SITES).toBeUndefined();
    vi.stubEnv('GIVEN_LINT', 'true');
    install({ root });
    expect(process.env.GIVEN_STEP_SITES).toBe('1');
  });

  test('hands the workers the locale', () => {
    install({ root }, { locale: 'de-DE' });
    expect(process.env.GIVEN_LOCALE).toBe('de-DE');
  });

  test('has its reporter provide the workers the glossary, its file resolved against the root', () => {
    const { reporters } = install(
      { root },
      { glossary: { file: 'GLOSSARY.md', format: 'table', avoidColumn: 'Avoid' } },
    );
    const reporter = reporters.find((r) => r instanceof GivenReporter);
    const provided: unknown[] = [];
    const project = {
      config: { benchmark: { enabled: false }, runner: RUNNER },
      provide: (key: string, value: unknown) => provided.push([key, value]),
    };
    reporter?.onInit({
      config: { root: resolve('vitest-root'), reporters: [] },
      projects: [project],
    } as never);
    reporter?.onTestRunStart();
    const file = join(root, 'GLOSSARY.md');
    expect(provided).toEqual([
      ['givenGlossary', { file, unreadable: `glossary file not found: ${file}.` }],
      // Without an output, no worker needs to hand over an image.
      ['givenImages', null],
    ]);
  });

  test("leaves Vitest's ProvidedContext alone, so a suite's own inject() offers nothing of Given.js's", () => {
    expectTypeOf<keyof ProvidedContext>().toEqualTypeOf<never>();
  });

  test('adds its reporter once beside the resolved ones, those of a --reporter flag included', () => {
    const reporters: unknown[] = [['dot', {}], new GivenReporter()];
    install({ root }, {}, reporters);
    expect(reporters).toHaveLength(2);
    const { reporters: added } = install({ root }, {}, [['dot', {}]]);
    expect(added[0]).toEqual(['dot', {}]);
    expect(added[1]).toBeInstanceOf(GivenReporter);
    expect(added).toHaveLength(2);
  });
});
