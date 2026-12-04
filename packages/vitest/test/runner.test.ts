import { narrationText } from '@given-js/core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { TestModule } from 'vitest/node';
import type { GivenResult } from '../src/meta.ts';
import { given } from '../src/plugin.ts';
import { moduleErrors, runFixtures, runner } from './run-fixtures.ts';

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

describe('the runner', () => {
  let byName: Map<string, Record<string, unknown>>;

  beforeAll(async () => {
    byName = results(await runFixtures('runner', ['outcomes.test.ts'], { runner }));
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

  test('a failing afterEach after a passing body counts as a teardown error', () => {
    expect(byName.get('passes, then its teardown fails')?.givenResult).toMatchObject({
      bodyStarted: true,
      errorsBeforeTeardown: 0,
    });
  });

  test('an error in the body drops the then of a When…Then', () => {
    expect(byName.get('fails in its body')?.givenResult).toMatchObject({ errorsBeforeTeardown: 1 });
    expect(stepTexts(byName.get('fails in its body'))).toEqual(['when a customer tries to buy']);
  });

  test('a retried test records its last attempt', () => {
    expect(stepTexts(byName.get('passes on its retry'))).toEqual(['when attempt 2']);
  });

  test('a test.for case carries its row, custom ID and position', () => {
    expect(byName.get('Paying 1')?.givenResult).toMatchObject({
      row: { cells: { euros: '1', served: false }, customId: 'a-euro-short', index: 0 },
    });
    expect(byName.get('Paying 2')?.givenResult).toMatchObject({
      row: { cells: { euros: '2', served: true }, customId: null, index: 1 },
    });
    const parts = (
      byName.get('Paying 2')?.givenResult as {
        recorded: { steps: { narration: { parts: { rowRendered?: string | null }[] } }[] };
      }
    ).recorded.steps[0]?.narration.parts;
    expect(parts?.[1]).toMatchObject({ expression: 'euros', rowRendered: '2' });
  });
});

describe('hooks', () => {
  let modules: TestModule[];
  beforeAll(async () => {
    modules = await runFixtures('runner', ['hooks.test.ts'], { runner });
  });

  function outcome(name: string) {
    const testCase = modules
      .flatMap((m) => [...m.children.allTests()])
      .find((t) => t.name === name);
    return {
      steps: stepTexts(testCase?.meta() as Record<string, unknown> | undefined),
      errors: (testCase?.result().errors ?? []).map((e) => e.message),
    };
  }

  test('a when step in beforeEach fails its test', () => {
    expect(outcome('is refused').errors).toEqual([
      'Given.js: a when step before the test body ("I buy too early"), in a beforeEach hook. Setup narrates given steps only: Given`…`.',
    ]);
  });

  test('a step in afterEach fails the test and records nothing', () => {
    expect(outcome('fails the test')).toEqual({
      steps: ['when I buy'],
      errors: [
        'Given.js: a step after the test body ("a cleaned machine"), in an afterEach hook, an onTestFinished callback, a cleanup or a fixture\'s teardown. Narrate it in the body.',
      ],
    });
  });

  test("a fixture's setup is the body's, so it narrates any phase", () => {
    expect(outcome('a fixture narrates any phase')).toEqual({
      steps: ['when the machine warms up', 'then it is warm: true'],
      errors: [],
    });
  });
});

describe('shared steps', () => {
  let byName: Map<string, Record<string, unknown>>;

  beforeAll(async () => {
    byName = results(await runFixtures('runner', ['shared.test.ts'], { runner }));
  });

  test('a beforeAll in the file leads its scenarios', () => {
    expect(stepTexts(byName.get('at the top level'))).toEqual([
      'given a coffee machine',
      'when I buy a coffee',
    ]);
  });

  test('a retried test starts each attempt with the shared steps, once', () => {
    expect(stepTexts(byName.get('retried'))).toEqual([
      'given a coffee machine',
      'given a full tank',
      'given an empty cup',
      'when attempt 2',
    ]);
  });

  test('a test without scenario still records nothing', () => {
    expect(byName.get('without scenario')?.givenResult).toMatchObject({ recorded: null });
  });

  test('nested blocks lead outermost first, before beforeEach and the body', () => {
    expect(stepTexts(byName.get('nested'))).toEqual([
      'given a coffee machine',
      'given a full tank',
      'given a regular customer',
      'given an empty cup',
      'when they order their usual',
    ]);
  });

  // Their steps warn in the worker; runFixtures fails on any error the run reports.
  test('concurrent blocks run without failing', () => {
    expect(byName.get('left test')?.givenResult).toMatchObject({ recorded: null });
    expect(byName.get('right test')?.givenResult).toMatchObject({ recorded: null });
  });
});

describe('blocks that never run', () => {
  let modules: TestModule[];
  beforeAll(async () => {
    modules = await runFixtures('runner', ['skipped-blocks.test.ts', 'only.test.ts'], { runner });
  });

  function outcome(name: string) {
    const testCase = modules
      .flatMap((m) => [...m.children.allTests()])
      .find((t) => t.name === name);
    return {
      steps: stepTexts(testCase?.meta() as Record<string, unknown> | undefined),
      errors: (testCase?.result().errors ?? []).map((e) => e.message),
    };
  }

  test('a skipped or todo sibling leaves a later block its shared steps', () => {
    expect(outcome('still led by its block').steps).toEqual([
      'given a full tank',
      'when I buy a coffee',
    ]);
  });

  test('a sibling .only filters out leaves the block its shared steps', () => {
    expect(outcome('led by its block').steps).toEqual(['given a full tank', 'when I buy a coffee']);
  });

  test('a step in an aroundEach hook records nothing and fails no test', () => {
    expect(outcome('first around')).toEqual({ steps: ['when I buy a coffee'], errors: [] });
    expect(outcome('second around')).toEqual({ steps: ['when I buy another'], errors: [] });
  });
});

describe('concurrent tests', () => {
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

describe('rows no scenario(…) takes', () => {
  test('fail their file once it is collected', async () => {
    const modules = await runFixtures('runner', ['unclaimed.test.ts'], { runner });
    expect(moduleErrors(modules, 'unclaimed.test.ts').join('\n')).toContain(
      'unclaimed.test.ts:4: these cases(…) rows were never taken by a scenario(…)',
    );
  });
});

describe('a runner the project configured', () => {
  afterAll(() => {
    for (const name of ['GIVEN_BASE_RUNNER', 'GIVEN_LOCALE', 'GIVEN_GLOSSARY']) {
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
