import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { TestInfo } from '@playwright/test';
import { attach, fmt, Given, scenario, Then, When } from '../src/index.ts';
import { declared } from './fakes.ts';
import { recordTest, type RecordedTest, stepMirror, test as givenTest } from '../src/fixture.ts';
import type { Recording } from '../src/recording.ts';

type Fixture = [(fixtures: object, use: () => Promise<void>, info?: TestInfo) => Promise<void>];
interface Step {
  title: string;
  location?: { file: string; line: number };
}

const steps = vi.hoisted((): Step[] => []);
// Playwright's own `test` runs steps and fixtures only inside its runner.
vi.mock('@playwright/test', () => ({
  test: {
    extend: (fixtures: object) => fixtures,
    step: async (title: string, body: () => unknown, options: object) => {
      steps.push({ title, ...options });
      return await body();
    },
  },
}));

const fixtures = givenTest as unknown as { _given: Fixture; _givenWorker: Fixture };

beforeEach(async () => {
  steps.length = 0;
  await fixtures._givenWorker[0]({}, () => Promise.resolve());
});

/** A test's info; Playwright gives its `scenario(…)` annotation, or a describe's, where it was declared. */
function testInfo(
  details?: ReturnType<typeof scenario>,
  declared: { line: number; column: number } = { line: 9, column: 3 },
): RecordedTest {
  const file = 'C:/suite/coffee.spec.ts';
  return {
    testId: 'id',
    file,
    line: 9,
    column: 3,
    titlePath: ['coffee.spec.ts', 'Paying'],
    annotations: details ? [{ ...details.annotation, location: { file, ...declared } }] : [],
    attachments: [],
    errors: [],
  };
}

function recordingOf(info: RecordedTest): Recording {
  const [attachment] = info.attachments;
  expect(attachment?.name).toBe('_given');
  return JSON.parse(String(attachment?.body)) as Recording;
}

const texts = (recording: Recording) =>
  recording.recorded?.steps.map((s) => [s.phase, s.attachments.length]);

describe('the test fixture', () => {
  test("records a scenario's steps, attaches them, and mirrors each at its line", async () => {
    const info = testInfo(scenario());
    const pay = When.helper('I pay {euros} €', (euros: number) => euros * 2);
    await fixtures._given[0](
      {},
      async () => {
        Given`a machine`;
        attach('Machine', { coffees: 10 });
        // A synchronous function's helper returns a promise here.
        const paid = pay(2);
        expect(paid).toBeInstanceOf(Promise);
        Then`I paid ${await paid} €`;
      },
      info as TestInfo,
    );
    const recording = recordingOf(info);
    expect(texts(recording)).toEqual([
      ['given', 1],
      ['when', 0],
      ['then', 0],
    ]);
    expect(steps.map((s) => s.title)).toEqual([
      'Given a machine',
      'When I pay 2 €',
      'Then I paid 4 €',
    ]);
    expect(steps.every((s) => s.location?.file.endsWith('fixture.test.ts'))).toBe(true);
    expect(Object.values(recording.mirrored)).toEqual(['given', 'when', 'then']);
    expect(Object.keys(recording.mirrored)[0]).toMatch(/^Given a machine\0\d+:\d+$/);
  });

  test('a step whose call site is unknown is mirrored without one', () => {
    stepMirror.line('given', 'Given a machine', null);
    expect(steps).toEqual([{ title: 'Given a machine' }]);
  });

  test('a test without scenario(…) gets no attachment', async () => {
    const info = testInfo();
    await recordTest(info, () => Promise.resolve());
    expect(info.attachments).toEqual([]);
  });

  test("the next test's recording starts empty", async () => {
    await recordTest(testInfo(scenario()), () => {
      Given`a machine`;
      return Promise.resolve();
    });
    const next = testInfo(scenario());
    await recordTest(next, () => Promise.resolve());
    expect(recordingOf(next)).toMatchObject({ recorded: { steps: [] }, mirrored: {} });
  });

  test('a step is compared with the row as the loop declared it', async () => {
    const row = { euros: 1 };
    const { euros } = row;
    const info = testInfo(scenario({ row }));
    await recordTest(info, () => {
      row.euros = 3;
      When`I pay ${euros} €`;
      return Promise.resolve();
    });
    const parts = recordingOf(info).recorded?.steps[0]?.narration.parts;
    expect(parts).toContainEqual(
      expect.objectContaining({ expression: 'euros', rowRendered: '1' }),
    );
  });

  test("a describe's row is not the test's", async () => {
    const euros = 1;
    const info = testInfo(scenario({ row: { euros } }), { line: 1, column: 1 });
    await recordTest(info, () => {
      When`I pay ${euros} €`;
      return Promise.resolve();
    });
    const parts = recordingOf(info).recorded?.steps[0]?.narration.parts;
    expect(parts).toContainEqual(
      expect.objectContaining({ expression: 'euros', rowRendered: null }),
    );
  });

  test('a test of a file the worker returns to, which Playwright does not load again, has its row', async () => {
    const euros = 1;
    const coffee = declared(scenario({ row: { euros } }));
    await recordTest(testInfo(coffee), () => Promise.resolve());
    const tea = declared(scenario({ row: { euros: 2 } }));
    await recordTest({ ...testInfo(tea), file: 'C:/suite/tea.spec.ts' }, () => Promise.resolve());
    const info = testInfo(coffee);
    await recordTest(info, () => {
      When`I pay ${euros} €`;
      return Promise.resolve();
    });
    const parts = recordingOf(info).recorded?.steps[0]?.narration.parts;
    expect(parts).toContainEqual(
      expect.objectContaining({ expression: 'euros', rowRendered: '1' }),
    );
  });

  test('a failed test leaves out the result its step announced', async () => {
    const info = testInfo(scenario());
    await recordTest(info, () => {
      When`I pay`.Then`I get a coffee`;
      info.errors.push({ message: 'Error: refused' });
      return Promise.resolve();
    });
    expect(texts(recordingOf(info))).toEqual([['when', 0]]);
  });
});

describe('the worker fixture', () => {
  test('keeps step call sites while the reporter says the lint is on', async () => {
    vi.stubEnv('GIVEN_STEP_SITES', '1');
    await fixtures._givenWorker[0]({}, () => Promise.resolve());
    const info = testInfo(scenario());
    await recordTest(info, () => {
      Given`a machine`;
      return Promise.resolve();
    });
    expect(recordingOf(info).recorded?.steps[0]?.site?.line).toBeGreaterThan(0);
    vi.unstubAllEnvs();
    await fixtures._givenWorker[0]({}, () => Promise.resolve());
    const off = testInfo(scenario());
    await recordTest(off, () => {
      Given`a machine`;
      return Promise.resolve();
    });
    expect(recordingOf(off).recorded?.steps[0]).not.toHaveProperty('site');
  });

  test('formats in the locale the reporter handed the worker, en-US without one', async () => {
    vi.stubEnv('GIVEN_LOCALE', 'de-DE');
    await fixtures._givenWorker[0]({}, () => Promise.resolve());
    expect(fmt(1234.5, {}).text).toBe('1.234,5');
    vi.unstubAllEnvs();
    await fixtures._givenWorker[0]({}, () => Promise.resolve());
    expect(fmt(1234.5, {}).text).toBe('1,234.5');
  });
});
