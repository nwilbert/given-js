import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { TestModule } from 'vitest/node';
import { moduleErrors, runFixtures } from './run-fixtures.ts';

const runner = fileURLToPath(new URL('../src/runner.ts', import.meta.url));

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
  const result = meta?.givenResult as
    | {
        recorded: {
          steps: { phase: string; narration: { parts: { value?: string; rendered?: string }[] } }[];
        } | null;
      }
    | undefined;
  return (result?.recorded?.steps ?? []).map(
    (s) => `${s.phase} ${s.narration.parts.map((p) => p.value ?? p.rendered ?? '').join('')}`,
  );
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
      errorsInTeardown: 0,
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
      errorsInTeardown: 1,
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
  const previous = process.env.GIVEN_BASE_RUNNER;

  beforeAll(() => {
    process.env.GIVEN_BASE_RUNNER = fileURLToPath(
      new URL('fixtures/runner/base-runner.ts', import.meta.url),
    );
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.GIVEN_BASE_RUNNER;
    else process.env.GIVEN_BASE_RUNNER = previous;
  });

  test('still has its hooks called, beneath Given.js', async () => {
    const byName = results(await runFixtures('runner', ['outcomes.test.ts'], { runner }));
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
