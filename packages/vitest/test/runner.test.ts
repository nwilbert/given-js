import { narrationText } from '@given-js/core/adapter';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import type { TestModule } from 'vitest/node';
import type { GivenResult } from '../src/meta.ts';
import { given } from '../src/plugin.ts';
import { moduleErrors, runFixtures, runner, sharedRuns } from './run-fixtures.ts';

// This file starts Vitest runs of its own, which a slow CI runner can keep past the default limits:
// 5 seconds for a test, 10 for a hook.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

function results(modules: TestModule[]) {
  const byName = new Map<string, Record<string, unknown>>();
  for (const module of modules) {
    for (const testCase of module.children.allTests()) {
      byName.set(testCase.name, testCase.meta() as Record<string, unknown>);
    }
  }
  return byName;
}

function stepTexts(meta: Record<string, unknown> | undefined): string[] {
  const result = meta?.givenResult as GivenResult | undefined;
  return (result?.recorded?.steps ?? []).map((s) => `${s.phase} ${narrationText(s.narration)}`);
}

/** A run of runner fixture files, started once however many tests read it. */
const run = sharedRuns((files) => runFixtures('runner', files, { runner }));

describe('the runner', () => {
  const files = ['outcomes.test.ts'];
  let byName: Map<string, Record<string, unknown>>;

  beforeAll(async () => {
    byName = results(await run(files));
  });

  test('records a passing scenario with its body started', () => {
    expect(byName.get('passes')?.givenResult).toMatchObject({
      bodyStarted: true,
      errorsBeforeTeardown: 0,
      row: null,
    });
    expect(stepTexts(byName.get('passes'))).toEqual(['when I buy a coffee', 'then it is served']);
  });

  test('records nothing for a test without scenario', () => {
    expect(byName.get('not a scenario')?.givenResult).toMatchObject({ recorded: null });
  });

  test('a failing beforeEach leaves the body unstarted, with the hook step recorded', () => {
    expect(byName.get('never starts')?.givenResult).toMatchObject({ bodyStarted: false });
    expect(stepTexts(byName.get('never starts'))).toEqual(['given a broken machine']);
  });

  test(
    'The runner tells a failing afterEach after a passing body from a failing body',
    scenario(),
    async () => {
      Given`a ${gj.scenario} whose body passes, and whose afterEach hook throws`;
      const name = 'passes, then its teardown fails';
      When`the test runs`;
      const ran = outcome(await run(files), name);
      Then`the test fails with the hook's error`;
      expect(ran.errors).toEqual(['teardown broke']);
      Then`its record shows a body that started and threw nothing, so the failure is the teardown's`;
      expect(ran.result).toMatchObject({ bodyStarted: true, errorsBeforeTeardown: 0 });
    },
  );

  test('An error in the body keeps every step it reached', scenario(), async () => {
    Given`a ${gj.scenario} whose body throws in its last ${gj.step}`;
    const name = 'fails in its body';
    When`the test runs`;
    const ran = outcome(await run(files), name);
    Then`that ${gj.step} is recorded too`;
    expect(ran.steps).toEqual(['when a customer tries to buy', 'then the machine refuses']);
    Then`the error counts as the body's`;
    expect(ran.result).toMatchObject({ errorsBeforeTeardown: 1 });
  });

  test('a retried test records its last attempt', () => {
    expect(stepTexts(byName.get('passes on its retry'))).toEqual(['when attempt 2']);
  });

  test('a test.for case carries its row and custom ID', () => {
    expect(byName.get('Paying 1')?.givenResult).toMatchObject({
      row: { cells: { euros: '1', served: false }, customId: 'a-euro-short' },
    });
    expect(byName.get('Paying 2')?.givenResult).toMatchObject({
      row: { cells: { euros: '2', served: true }, customId: null },
    });
    const row = (byName.get('Paying 2')?.givenResult as GivenResult).row;
    // In its own key order: the report puts every row of a scenario in the first one's.
    expect(Object.keys(row?.cells ?? {})).toEqual(['served', 'euros']);
    const parts = (
      byName.get('Paying 2')?.givenResult as {
        recorded: { steps: { narration: { parts: { rowRendered?: string | null }[] } }[] };
      }
    ).recorded.steps[0]?.narration.parts;
    expect(parts?.[1]).toMatchObject({ expression: 'euros', rowRendered: '2' });
  });
});

/** What Given.js recorded of a test, its steps' texts and the errors it failed with. */
function outcome(modules: TestModule[], name: string) {
  const testCase = modules.flatMap((m) => [...m.children.allTests()]).find((t) => t.name === name);
  const meta = testCase?.meta() as Record<string, unknown> | undefined;
  return {
    result: meta?.givenResult as GivenResult | undefined,
    steps: stepTexts(meta),
    errors: (testCase?.result().errors ?? []).map((e) => e.message),
  };
}

// One Vitest run for the fixtures of hooks and blocks, whose test names differ.
describe('hooks and blocks', () => {
  const files = ['hooks.test.ts', 'shared.test.ts', 'skipped-blocks.test.ts', 'only.test.ts'];
  let modules: TestModule[];
  const of = (name: string) => {
    const { steps, errors } = outcome(modules, name);
    return { steps, errors };
  };

  beforeAll(async () => {
    modules = await run(files);
  });

  describe('hooks', () => {
    test('a when step in beforeEach fails its test', () => {
      expect(of('is refused').errors).toEqual([
        'a when step before the test body ("I buy too early"), in a beforeEach hook. Setup narrates given steps only: Given`…`.',
      ]);
    });

    test('a step in afterEach fails the test and records nothing', () => {
      expect(of('fails the test')).toEqual({
        steps: ['when I buy'],
        errors: [
          'a step ("a cleaned machine") after the test body, in an afterEach hook, an onTestFinished callback, a cleanup or a fixture\'s teardown. Narrate setup in a before hook and the rest in the test body.',
        ],
      });
    });

    test("a fixture's setup is the body's, so it narrates any phase", () => {
      expect(of('a fixture narrates any phase')).toEqual({
        steps: ['when the machine warms up', 'then it is warm: true'],
        errors: [],
      });
    });
  });

  describe('shared steps', () => {
    test('A beforeAll at the top of a file leads its scenarios', scenario(), async () => {
      Given`a beforeAll at a test file's top level that records "a coffee machine"`;
      const name = 'at the top level';
      When`a ${gj.scenario} in that file runs`;
      const ran = outcome(await run(files), name);
      Then`its ${gj.step.s} start with that ${gj.sharedStep}, before its own`;
      expect(ran.steps).toEqual(['given a coffee machine', 'when I buy a coffee']);
    });

    test('a retried test starts each attempt with the shared steps, once', () => {
      expect(of('retried').steps).toEqual([
        'given a coffee machine',
        'given a full tank',
        'given an empty cup',
        'when attempt 2',
      ]);
    });

    test('a test without scenario still records nothing', () => {
      expect(of('without scenario').steps).toEqual([]);
    });

    test('nested blocks lead outermost first, before beforeEach and the body', () => {
      expect(of('nested').steps).toEqual([
        'given a coffee machine',
        'given a full tank',
        'given a regular customer',
        'given an empty cup',
        'when they order their usual',
      ]);
    });

    test('a step in afterAll fails its block though a failed beforeAll kept every test from running', () => {
      const block = modules
        .flatMap((m) => [...m.children.allSuites()])
        .find((s) => s.name === 'a block whose setup fails');
      expect((block?.errors() ?? []).map((e) => e.message)).toEqual([
        'the machine is broken',
        'a step ("a repaired machine") in an afterAll hook, or from a promise that outlived its test. Narrate setup in a before hook and the rest in the test body.',
      ]);
    });

    test("a scenario in a concurrent block fails, and a sibling's beforeAll steps lead no test", () => {
      expect(of('left test').steps).toEqual([]);
      expect(of('left test').errors.join('\n')).toContain('in describe.concurrent');
      expect(of('right test')).toEqual({
        steps: ['given a coffee machine', 'when I use the right machine'],
        errors: [],
      });
    });
  });

  describe('blocks that never run', () => {
    test('a skipped or todo sibling leaves a later block its shared steps', () => {
      expect(of('still led by its block').steps).toEqual([
        'given a full tank',
        'when I buy a coffee',
      ]);
    });

    test('a sibling .only filters out leaves the block its shared steps', () => {
      expect(of('led by its block').steps).toEqual(['given a full tank', 'when I buy a coffee']);
    });

    test('a step in an aroundEach hook records nothing and fails no test', () => {
      expect(of('first around')).toEqual({ steps: ['when I buy a coffee'], errors: [] });
      expect(of('second around')).toEqual({ steps: ['when I buy another'], errors: [] });
    });
  });
});

describe('concurrent tests', () => {
  test('a block that starts while a scenario runs fails that scenario', async () => {
    const modules = await runFixtures('runner', ['late-block.test.ts'], {
      runner,
      maxConcurrency: 2,
    });
    expect(outcome(modules, 'slow beside a block').errors).toEqual([
      expect.stringContaining(
        'block "two at a time > starts meanwhile" started while test "two at a time > slow beside a block" was still running in this worker.',
      ),
    ]);
  });

  test('without scenario run as they would without Given.js', async () => {
    const modules = await runFixtures('runner', ['plain-concurrent.test.ts'], { runner });
    const states = modules.flatMap((m) =>
      [...m.children.allTests()].map((t) => [t.name, t.result().state]),
    );
    expect(states).toEqual([
      ['plain, runs first', 'passed'],
      ['plain, starts while the first runs', 'passed'],
    ]);
  });
});

test("A `scenario()` outside a test's options fails its file", scenario(), async () => {
  Given`a \`scenario()\` bound to a variable that two tests take as their options`;
  const file = 'shared-scenario.test.ts';
  When`the file runs`;
  const modules = await runFixtures('runner', [file], { runner });
  Then`its file fails, naming the line of the call and saying to call it in each test's options`;
  expect(moduleErrors(modules, file)).toEqual([
    expect.stringContaining(
      "shared-scenario.test.ts:5 is not in a test's options, so the report would show each test it marks at that line. Call scenario() in each test's own options: test('…', scenario(), …).",
    ),
  ]);
  Then`neither test runs`;
  const tests = modules.flatMap((m) => [...m.children.allTests()]);
  expect(tests).toEqual([]);
});

describe('rows no scenario(…) takes', () => {
  test('fail their file once it is collected', async () => {
    const modules = await runFixtures('runner', ['unclaimed.test.ts'], { runner });
    expect(moduleErrors(modules, 'unclaimed.test.ts').join('\n')).toContain(
      'unclaimed.test.ts:4: these cases(…) rows were never taken by a scenario(…)',
    );
  });

  test('join the error of a file whose collection failed, which stays', async () => {
    const modules = await runFixtures('runner', ['unclaimed-broken.test.ts'], { runner });
    const errors = moduleErrors(modules, 'unclaimed-broken.test.ts');
    expect(errors).toEqual([
      'the file breaks while it is collected',
      expect.stringContaining('these cases(…) rows were never taken by a scenario(…)'),
    ]);
  });

  test('fail their own file, not the next one, when one worker collects both', async () => {
    const modules = await runFixtures('isolate', ['a-stray.test.ts', 'b-plain.test.ts'], {
      runner,
      isolate: false,
    });
    expect(moduleErrors(modules, 'a-stray.test.ts').join('\n')).toContain(
      'a-stray.test.ts:5: these cases(…) rows were never taken by a scenario(…)',
    );
    expect(moduleErrors(modules, 'b-plain.test.ts')).toEqual([]);
  });
});

describe('a runner the project configured', () => {
  afterAll(() => {
    for (const name of ['GIVEN_BASE_RUNNER', 'GIVEN_LOCALE']) {
      Reflect.deleteProperty(process.env, name);
    }
  });

  // `#base-runner` is a package import of the fixture project, so only the project resolves it.
  test('still has its hooks called, beneath Given.js, resolved from the project', async () => {
    const modules = await runFixtures('runner', ['outcomes.test.ts'], {
      runner: '#base-runner',
      plugins: [given()],
    });
    const byName = results(modules);
    expect(byName.get('passes')?.base).toEqual([
      'onBeforeRunTask',
      'onBeforeTryTask',
      'runTask',
      'onTaskFinished',
      'onAfterRetryTask',
    ]);
    expect(byName.get('passes')?.givenResult).toMatchObject({ bodyStarted: true });
  });
});
