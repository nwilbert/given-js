import { describe, expect, test } from 'vitest';
import { named } from '@given-js/core';
import { Given, scenario as narrated, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { TestError } from '@playwright/test/reporter';
import { scenario } from '../src/scenario.ts';
import { stepKey } from '../src/recording.ts';
import { refusalOf, refusalsIn, scenarioResults } from '../src/results.ts';
import { type Recording } from '../src/recording.ts';
import { type FakeTest, fakeResult, fakeStep, fakeSuite, fakeTest } from './fakes.ts';

const results = (...tests: FakeTest[]) =>
  scenarioResults(fakeSuite(...tests.map(fakeTest)), 'C:/suite');

function only(fake: Omit<FakeTest, 'title'>) {
  const [result] = results({ title: 'Paying', ...fake });
  if (!result) throw new Error('no result');
  return result;
}

const refused: TestError = { message: 'Error: refused', stack: 'Error: refused\n at x (a.ts:1:2)' };
const skip = { type: 'skip', description: 'out of beans' };

describe('a status', () => {
  const beforeHooks = (error: TestError) =>
    fakeStep('hook', 'Before Hooks', { steps: [fakeStep('hook', 'beforeEach hook', { error })] });
  const failing = fakeResult({ status: 'failed', errors: [refused] });

  test.for<[string, Omit<FakeTest, 'title'>, string]>([
    ['a passed test', {}, 'passed'],
    ['a failed test', { results: [failing] }, 'failed'],
    ['a test.fail that failed', { results: [failing], expectedStatus: 'failed' }, 'xfailed'],
    ['a test.fail that passed', { expectedStatus: 'failed' }, 'failed'],
    [
      'a failed hook',
      {
        results: [
          fakeResult({ status: 'failed', errors: [refused], steps: [beforeHooks(refused)] }),
        ],
      },
      'error',
    ],
    [
      'a failed hook beside a failed body',
      {
        results: [
          fakeResult({
            status: 'failed',
            errors: [refused, { value: '42' }],
            steps: [beforeHooks(refused)],
          }),
        ],
      },
      'failed',
    ],
    ['an interrupted test', { results: [fakeResult({ status: 'interrupted' })] }, 'error'],
    ['a test without a result', { results: [] }, 'skipped'],
    [
      'a test the global timeout cut off',
      { results: [fakeResult({ status: 'skipped', steps: [fakeStep('hook', 'Before Hooks')] })] },
      'error',
    ],
  ])('%s is %s', ([, fake, status]) => {
    expect(only(fake).status).toBe(status);
  });

  test('the last attempt decides', () => {
    expect(only({ results: [failing, fakeResult()] })).toMatchObject({
      status: 'passed',
      error: null,
    });
  });

  test('a failure without an error of its own says what went wrong', () => {
    expect(only({ expectedStatus: 'failed' }).error?.message).toBe('Expected to fail, but passed.');
    const interrupted = only({ results: [fakeResult({ status: 'interrupted' })] });
    expect(interrupted.error?.message).toBe('Interrupted.');
  });

  test("a skipped test's reason is its last described skip, or that it did not run", () => {
    const skipped = [fakeResult({ status: 'skipped' })];
    const given = { results: skipped, expectedStatus: 'skipped' } as const;
    expect(only(given).reason).toBeNull();
    expect(only({ ...given, annotations: [skip, { type: 'fixme' }] }).reason).toBe('out of beans');
    expect(only({ results: skipped }).reason).toBe('did not run');
  });
});

describe('an error', () => {
  test('loses its colors, and its name leaves the message', () => {
    const cause = { value: "'worn out'" };
    const message = '\u001b[31mTypeError: no\nwater\u001b[39m';
    const stack = `${message}\n    at brew (C:\\suite\\coffee.ts:3:5)`;
    const { error, further } = only({
      results: [fakeResult({ status: 'failed', errors: [{ message, stack, cause }, refused] })],
    });
    expect(error).toMatchObject({ name: 'TypeError', message: 'no\nwater' });
    expect(error?.frames).toHaveLength(1);
    expect(error?.cause).toMatchObject({ name: 'Error', message: "'worn out'" });
    expect(further.map((e) => e.message)).toEqual(['refused']);
  });

  test('is a refusal when a GivenError', () => {
    expect(refusalOf({ message: 'GivenError: no step is open.' })).toBe('no step is open.');
    expect(refusalOf({ message: 'Error: GivenError: x' })).toBeNull();
    expect(refusalOf({})).toBeNull();
  });
});

describe('scenarios', () => {
  test('come by file; a test without scenario(…) is none', () => {
    const found = results(
      { title: 'c', file: 'C:/suite/b.spec.ts' },
      { title: 'a', file: 'C:/suite/a.spec.ts' },
      { title: 'plain', details: null },
      { title: 'b', file: 'C:/suite/a.spec.ts' },
    );
    expect(found.map((r) => r.title)).toEqual(['a', 'b', 'c']);
  });

  /** One test per row, as a loop around a `test` declares them. */
  const loop = (rows: object[], fake: Partial<FakeTest> = {}) =>
    rows.map((row, i) => ({
      title: `Paying ${String(i)}`,
      details: declared(`Paying ${String(i)}`, scenario({ row })),
      ...fake,
    }));
  const declared = (_title: string, details: ReturnType<typeof scenario>) => details;

  test("rows take the first one's key order, and rows with other keys are refused", () => {
    const [, second] = results(
      ...loop([
        { euros: 1, served: false },
        { served: true, euros: 2 },
      ]),
    );
    expect(Object.keys(second?.row?.cells ?? {})).toEqual(['euros', 'served']);
    expect(() => results(...loop([{ euros: 1 }, { cents: 100 }]))).toThrow(
      'the rows of "Paying ${String(i)}" have different keys (euros, then cents)',
    );
    expect(() => results(...loop([{ euros: 1 }, { euros: 2, served: true }]))).toThrow(
      'different keys',
    );
  });

  test('a title that shows other values than its row is refused', () => {
    const paying = (euros: number, served: boolean, row: object) => ({
      title: `Paying ${String(euros)} ${served ? 'well' : 'badly'}`,
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions -- as a suite writes it
      details: declared(`Paying ${euros} ${served ? 'well' : 'badly'}`, scenario({ row })),
    });
    expect(results(paying(1, true, { euros: 1, served: true }))).toHaveLength(1);
    expect(results(paying(1, false, { euros: 1, served: false }))).toHaveLength(1);
    expect(() => results(paying(1, true, { euros: 100, served: false }))).toThrow(
      'the title "Paying 1 well" shows other values than its row, which reads "Paying 100 badly"',
    );
  });

  test("a shard's paths move from the checkout it ran in to the one that merges", () => {
    const recording: Recording = {
      file: '/__w/repo/tests/coffee.spec.ts',
      recorded: null,
      mirrored: [],
    };
    const given = {
      ...(JSON.parse(scenario({ row: { euros: 1 } }).annotation.description) as object),
      site: { file: '/__w/repo/tests/rows.ts', line: 3, column: 1 },
    };
    const details = {
      tag: ['@given'],
      annotation: { type: '_given', description: JSON.stringify(given) },
    };
    const stack = 'Error: refused\n    at pay (/__w/repo/src/pay.ts:1:2)\n    at /opt/x.js:1:1';
    const failed = fakeResult({ status: 'failed', errors: [{ stack }] }, recording);
    const file = '/home/runner/repo/tests/coffee.spec.ts';
    const [ran, skipped] = results(
      { title: 'Paying', file, details, results: [failed] },
      // It never reached a worker, so the others say where the shard ran.
      { title: 'Paying later', file, details, results: [fakeResult({ status: 'skipped' }, null)] },
    );
    expect(ran?.meta.site?.file).toBe('/home/runner/repo/tests/rows.ts');
    expect(skipped?.meta.site?.file).toBe('/home/runner/repo/tests/rows.ts');
    expect(ran?.meta.scenarioId).toBe(skipped?.meta.scenarioId);
    expect(ran?.error?.frames.map((f) => f.file)).toEqual([
      '/home/runner/repo/src/pay.ts',
      '/opt/x.js',
    ]);
  });

  test('a project is the first parameter once a scenario ran in two', () => {
    const rows = [named('a-euro-short', { euros: 1 }), { euros: 2 }];
    const [one] = results(...loop(rows, { project: 'desktop' }));
    expect(one?.meta.rowKeys).toEqual(['euros']);
    const both = results(
      ...loop(rows, { project: 'desktop' }),
      ...loop(rows, { project: 'phone' }),
    );
    expect(both.map((r) => [r.meta.rowKeys, r.row?.customId])).toEqual([
      [['project', 'euros'], 'desktop, a-euro-short'],
      [['project', 'euros'], null],
      [['project', 'euros'], 'phone, a-euro-short'],
      [['project', 'euros'], null],
    ]);
  });

  test('a row key project is refused only beside the column', () => {
    const rows = [{ project: 'x' }];
    expect(results(...loop(rows))).toHaveLength(1);
    expect(() =>
      results(...loop(rows, { project: 'desktop' }), ...loop(rows, { project: 'phone' })),
    ).toThrow('has the key project');
  });

  test('a repeated test is its first repeat that failed, else its first', () => {
    const repeat = (repeatEachIndex: number, duration: number, fake: Partial<FakeTest> = {}) => ({
      title: 'Paying',
      repeatEachIndex,
      results: [fakeResult({ duration })],
      ...fake,
    });
    expect(results(repeat(0, 1), repeat(1, 2)).map((r) => r.durationMs)).toEqual([1]);
    const unexpected = { outcome: 'unexpected' } as const;
    const failed = results(repeat(0, 1), repeat(1, 2, unexpected), repeat(2, 3, unexpected));
    expect(failed.map((r) => r.durationMs)).toEqual([2]);
    expect(() => results(repeat(0, 1), repeat(0, 2))).toThrow(
      '"coffee.spec.ts › Paying" ran twice in a project without a name',
    );
    const named = { project: 'desktop' };
    expect(() => results(repeat(0, 1, named), repeat(0, 2, named))).toThrow(
      'ran twice in the project "desktop"',
    );
  });
});

describe('refusals', () => {
  const step = (title: string) => fakeStep('test.step', title, { line: 3 });
  const refusals = (...tests: FakeTest[]) =>
    refusalsIn(fakeSuite(...tests.map(fakeTest)), 'C:/suite');

  test('a scenario whose annotation another option replaced is refused', () => {
    const lost = { title: 'Paying', details: null, tags: ['@given'] };
    expect(refusals(lost)).toEqual([
      expect.stringContaining('annotation: [scenario().annotation, { … }]'),
    ]);
  });

  test('every attempt names its GivenErrors, each once, with where', () => {
    const errors = [{ message: 'GivenError: no step is open.' }];
    const attempts = [
      fakeResult({ status: 'failed', errors }),
      fakeResult({ errors }),
      fakeResult(),
    ];
    expect(refusals({ title: 'Paying', describes: ['', 'Kiosk'], results: attempts })).toEqual([
      'no step is open. (coffee.spec.ts › Kiosk › Paying)',
    ]);
  });

  test('a when or then before the test body, and any step after it, is refused', narrated(), () => {
    Given`a test with a given and a when ${Gj.Step.l} in a beforeEach hook, and a then in an afterEach hook`;
    const titles = ['Given a cup', 'When I pay', 'Then I leave'];
    const mirrored = titles.map((title) => stepKey(title, { line: 3, column: 1 }));
    const steps = [
      fakeStep('hook', 'Before Hooks', {
        steps: [step('Given a cup'), step('When I pay'), step("When the suite's own step")],
      }),
      step('When I pay'),
      fakeStep('hook', 'After Hooks', { steps: [step('Then I leave'), fakeStep('hook', 'x')] }),
    ];
    When`the run ends`;
    const found = refusals({
      title: 'Paying',
      results: [
        fakeResult({ steps }, { file: 'C:/suite/coffee.spec.ts', recorded: null, mirrored }),
      ],
    });
    Then`the when and the then are refused: setup narrates given ${Gj.Step.l.s} only, and teardown none`;
    expect(found).toEqual([
      expect.stringContaining('a step ("When I pay") before the test body'),
      expect.stringContaining('a step ("Then I leave") after the test body'),
    ]);
  });

  test("a scenario under Playwright's own test is refused", narrated(), () => {
    Given`a ${Gj.Scenario.l} whose test comes from @playwright/test, so no ${Gj['Automatic fixture'].l} recorded it`;
    const unrecorded = (status: 'passed' | 'failed') => [fakeResult({ status }, null)];
    When`it passes`.Then`the run is refused, naming the import it needs`;
    expect(refusals({ title: 'Paying', results: unrecorded('passed') })).toEqual([
      expect.stringContaining('Import test from @given-js/playwright.'),
    ]);
    const failed = [fakeResult({ status: 'failed' }, null)];
    expect(refusals({ title: 'Paying', expectedStatus: 'failed', results: failed })).toHaveLength(
      1,
    );
    // A failed beforeAll keeps the fixture from running, too.
    expect(refusals({ title: 'Paying', results: unrecorded('failed') })).toEqual([]);
    expect(refusals({ title: 'Paying', details: null, results: unrecorded('passed') })).toEqual([]);
  });
});
