import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  type CapturedStep,
  type Phase,
  type ScenarioResult,
  stepTitle,
} from '@given-js/core/adapter';
import type { Location, TestResult, TestStep } from '@playwright/test/reporter';
import { stepKey } from '../src/recording.ts';
import { scenarioResults } from '../src/results.ts';
import { siteIn } from '../../../test/source-site.ts';
import { type FakeTest, fakeResult, fakeStep, fakeSuite, fakeTest } from './fakes.ts';

// The fixtures, hooks and tests that the fake step trees point at.
const source = fileURLToPath(new URL('fixtures/read/coffee.ts', import.meta.url));
const root = dirname(source);

const at = (needle: string): Location => siteIn(source, needle);

/**
 * What a test's step tree holds: a given step by its text, the fixture Playwright titles so, a hook,
 * a helper that narrates a step of its own, a helper the recorder nested under the step before, and
 * a step of the suite's own.
 */
type Node =
  | string
  | { fixture: string; at?: string; inside: Node[]; failed?: boolean }
  | { hook: string; inside: Node[]; failed: boolean }
  | { helper: string; inner: string }
  | { nested: string }
  | { own: string };

const fxAt = (title: string, needle: string, ...inside: Node[]): Node => ({
  fixture: title,
  at: needle,
  inside,
});
const fx = (title: string, ...inside: Node[]): Node => fxAt(title, 'extend<', ...inside);
const hook = (needle: string, ...inside: Node[]): Node => ({ hook: needle, inside, failed: false });

const given = (narration: string, children: CapturedStep[] = []): CapturedStep => ({
  phase: 'given',
  narration: { parts: [{ kind: 'literal', value: narration }] },
  children,
  attachments: [],
});

let line = 1000;

/**
 * A result whose hooks hold `before` and `after`, and whose body narrated `body`, as recorded, run by
 * `worker`.
 */
function ran(
  before: Node[],
  {
    body = [],
    after = [],
    recorded = true,
    worker = 0,
  }: { body?: string[]; after?: Node[]; recorded?: boolean; worker?: number } = {},
): TestResult {
  const steps: CapturedStep[] = [];
  const mirrored: Record<string, Phase> = {};
  // Each of Given.js's steps in Playwright's tree, at a line of its own, as the fixture mirrors it.
  const mirror = (step: CapturedStep, inner: TestStep[] = []): TestStep => {
    const title = stepTitle(step.phase, step.narration);
    line += 1;
    mirrored[stepKey(title, { line, column: 1 })] = step.phase;
    return fakeStep('test.step', title, {
      steps: inner,
      location: { file: source, line, column: 1 },
    });
  };
  const tree = (node: Node): TestStep => {
    if (typeof node === 'string') {
      const step = given(node);
      steps.push(step);
      return mirror(step);
    }
    if ('helper' in node) {
      const step = given(node.helper, [given(node.inner)]);
      steps.push(step);
      return mirror(
        step,
        step.children.map((child) => mirror(child)),
      );
    }
    if ('nested' in node) {
      // The recorder nests a helper under the open line of its phase, wherever that line was.
      const step = given(node.nested);
      steps.at(-1)?.children.push(step);
      return mirror(step);
    }
    if ('own' in node) return fakeStep('test.step', node.own, { line: 1 });
    const error = node.failed ? { error: { message: 'Error: broken' } } : {};
    if ('fixture' in node) {
      const title = `Fixture ${JSON.stringify(node.fixture)}`;
      const location = node.at === undefined ? undefined : at(node.at);
      return fakeStep('fixture', title, { steps: node.inside.map(tree), location, ...error });
    }
    return fakeStep('hook', 'a hook', {
      steps: node.inside.map(tree),
      location: at(node.hook),
      ...error,
    });
  };
  const hooks = [
    fakeStep('hook', 'Before Hooks', { steps: before.map(tree) }),
    fakeStep('hook', 'After Hooks', { steps: after.map(tree) }),
  ];
  for (const each of body) {
    const step = given(each);
    steps.push(step);
    mirror(step);
  }
  const recording = { file: source, recorded: { steps, unread: [] }, mirrored };
  return fakeResult({ steps: hooks, workerIndex: worker }, recorded ? recording : null);
}

/** The scenario test of `name` in the source, in `project` where one test runs twice. */
const scenarioOf = (name: string, result: TestResult, project = ''): FakeTest => ({
  title: name,
  file: source,
  location: at(`test('${name}'`),
  project,
  results: [result],
});

/** Each step's text, a child's indented under its parent's. */
const texts = ({ recorded }: ScenarioResult) => (recorded ? lines(recorded.steps, '') : undefined);

const lines = (steps: CapturedStep[], indent: string): string[] =>
  steps.flatMap((step) => [
    indent + stepTitle(step.phase, step.narration).replace('Given ', ''),
    ...lines(step.children, `${indent}  `),
  ]);

function narrated(tests: FakeTest[], warnings: string[] = []) {
  const warn = (message: string) => warnings.push(message);
  return scenarioResults(fakeSuite(...tests.map(fakeTest)), root, warn).map(texts);
}

const water = fx('water', 'water');
const tank = fx('Fill the tank', 'a full tank');
const beans = fx('beans', 'beans');
// Playwright's own, which shows no place.
const page: Node = { fixture: 'page', inside: [] };

describe("a worker fixture's given steps", () => {
  test('come first in every scenario that uses the fixture, whichever set it up', () => {
    expect(
      narrated([
        scenarioOf('beans', ran([beans], { body: ['I grind'] })),
        scenarioOf('both', ran([page, water, tank], { body: ['I brew'] })),
        scenarioOf('tank', ran([], { body: ['I pour'] })),
      ]),
    ).toEqual([
      ['beans', 'I grind'],
      ['beans', 'water', 'a full tank', 'I brew'],
      ['water', 'a full tank', 'I pour'],
    ]);
  });

  test('reach a scenario through its hooks and fixtures, an automatic one first', () => {
    const cup = hook('beforeEach(({ cup', fx('cup', 'a cup'));
    expect(
      narrated([
        scenarioOf('beans', ran([beans])),
        scenarioOf('tank', ran([water, tank])),
        { ...scenarioOf('none', ran([fx('mug'), cup])), describes: ['automatic'] },
        { ...scenarioOf('none', ran([cup], { after: [hook('afterEach')] })), describes: ['after'] },
      ]),
    ).toEqual([
      ['beans'],
      ['water', 'a full tank'],
      ['water', 'a full tank', 'beans', 'a cup'],
      ['beans', 'water', 'a full tank', 'a cup'],
    ]);
  });

  test("are the first case's in every case that uses the fixture, the ones that set it up too", () => {
    expect(
      narrated([
        scenarioOf('beans', ran([fx('beans', 'beans 0')])),
        scenarioOf('both', ran([fx('beans', 'beans 1'), water, tank])),
      ]),
    ).toEqual([['beans 0'], ['beans 0', 'water', 'a full tank']]);
  });

  test("stay out of a case whose hooks or fixtures failed before its function, a beforeAll's and one that never ran", () => {
    const failed: Node = { hook: 'beforeEach(() =>', inside: [], failed: true };
    expect(
      narrated([
        scenarioOf('beans', ran([beans])),
        scenarioOf('both', ran([failed])),
        scenarioOf(
          'both',
          ran([{ fixture: 'broken', at: 'extend<', inside: [], failed: true }]),
          'fx',
        ),
        scenarioOf('none', ran([hook('beforeAll')])),
        { ...scenarioOf('tank', ran([])), results: [] },
      ]),
    ).toEqual([['beans'], [], [], [], undefined]);
  });

  test("are those of the case's own project", () => {
    expect(
      narrated([
        scenarioOf('beans', ran([fx('beans', 'beans on chromium')]), 'chromium'),
        scenarioOf('beans', ran([fx('beans', 'beans on firefox')], { worker: 1 }), 'firefox'),
        scenarioOf('grind', ran([], { worker: 1 }), 'firefox'),
      ]),
    ).toEqual([['beans on chromium'], ['beans on firefox'], ['beans on firefox']]);
  });

  test("are those of the definition the case's worker set up, where two have one name", () => {
    expect(
      narrated([
        scenarioOf('beans', ran([beans])),
        scenarioOf('both', ran([fxAt('beans', 'extend({ beans', 'decaf beans')], { worker: 1 })),
        scenarioOf('grind', ran([], { worker: 1 })),
      ]),
    ).toEqual([['beans'], ['decaf beans'], ['decaf beans']]);
  });

  test('are none where only tests without scenario(…) set the fixture up', () => {
    const plain = { ...scenarioOf('beans', ran([beans], { recorded: false })), details: null };
    expect(narrated([plain, scenarioOf('both', ran([water, tank]))])).toEqual([
      ['water', 'a full tank'],
    ]);
  });

  test("are an override's too, found by the title it keeps, with what it destructures", () => {
    const refilled = fxAt('Fill the tank', 'extend({ tank', 'refilled');
    expect(
      narrated([
        scenarioOf('beans', ran([beans])),
        scenarioOf('both', ran([water, tank, refilled])),
        scenarioOf('tank', ran([])),
      ]),
    ).toEqual([
      ['beans'],
      ['beans', 'water', 'a full tank', 'refilled'],
      ['water', 'beans', 'a full tank', 'refilled'],
    ]);
  });

  test("keep a helper's own step, though the next step has its title", () => {
    const filling = fx('Fill the tank', { helper: 'a full tank', inner: 'a cup' });
    expect(
      narrated([
        scenarioOf('both', ran([water, filling], { body: ['a cup'] })),
        scenarioOf('tank', ran([], { body: ['I pour'] })),
      ]),
    ).toEqual([
      ['water', 'a full tank', '  a cup', 'a cup'],
      ['water', 'a full tank', '  a cup', 'I pour'],
    ]);
  });

  test('are those of a fixture whose other options are no literals', () => {
    const boiler = fx('boiler', 'a hot boiler');
    expect(narrated([scenarioOf('none', ran([boiler])), scenarioOf('boiler', ran([]))])).toEqual([
      ['a hot boiler'],
      ['a hot boiler'],
    ]);
  });

  test('leave a step another fixture or hook recorded under them where it was', () => {
    const valve = hook('beforeEach(() =>', { nested: 'the valve is open' });
    expect(
      narrated([
        scenarioOf('tank', ran([water, tank, valve])),
        scenarioOf('both', ran([beans, hook('beforeEach(() =>', 'the valve is open')])),
      ]),
    ).toEqual([
      ['water', 'a full tank', 'the valve is open'],
      ['beans', 'water', 'a full tank', 'the valve is open'],
    ]);
  });

  test('are found under a step another fixture recorded', () => {
    expect(
      narrated([
        scenarioOf('beans', ran([fx('cup', 'a cup'), fx('beans', { nested: 'beans' })])),
        scenarioOf('grind', ran([])),
      ]),
    ).toEqual([['beans', 'a cup'], ['beans']]);
  });

  test("are not a step of the suite's own that has the title of one", () => {
    const own = fx('beans', { own: 'Given a full tank' });
    expect(narrated([scenarioOf('both', ran([own, tank])), scenarioOf('tank', ran([]))])).toEqual([
      ['a full tank'],
      ['a full tank'],
    ]);
  });
});

describe('what the reporter cannot read', () => {
  const unreadable = [
    scenarioOf('imported', ran([hook('beforeAll(imported'), hook('beforeEach(imported')]), 'a'),
    scenarioOf('imported', ran([hook('beforeEach(imported')]), 'b'),
    scenarioOf(
      'none',
      ran([fxAt('cup', 'extend(fixtures'), fx('kettle'), fx('grinder'), fx('scoped')]),
    ),
  ];

  test('is warned of once, where a scenario uses it and a worker fixture narrated steps', () => {
    const warnings: string[] = [];
    narrated([scenarioOf('beans', ran([beans])), ...unreadable], warnings);
    const place = (needle: string) => `coffee.ts:${String(at(needle).line)}`;
    const stay = 'so the steps of a worker fixture it uses stay in the test that set it up.';
    expect(warnings).toEqual([
      `could not read the fixtures at ${place('extend(fixtures')} (its fixtures are no object literal), ${stay}`,
      `could not read Fixture "kettle" at ${place('extend<')} (it is defined by a computed name or a spread), ${stay}`,
      `could not read which fixtures the hook at ${place('beforeEach(imported')} uses (its function is not declared in its file), ${stay}`,
      `could not read which fixtures the test at ${place("test('imported'")} uses (its function is not declared in its file), ${stay}`,
      `could not read the fixture "grinder" at ${place('extend<')} (its function is not declared in its file), ${stay}`,
      `could not read the fixture "scoped" at ${place('extend<')} (its scope option is not a literal), ${stay}`,
    ]);
  });

  test('is not warned of while no worker fixture narrated steps', () => {
    const warnings: string[] = [];
    narrated(unreadable, warnings);
    expect(warnings).toEqual([]);
  });
});
