import { describe, expect, test } from 'vitest';
import { type CapturedStep, type ScenarioResult, stepTitle } from '@given-js/core';
import type { TestResult, TestStep } from '@playwright/test/reporter';
import { scenarioResults } from '../src/results.ts';
import { scenario } from '../src/scenario.ts';
import { type FakeTest, fakeResult, fakeStep, fakeSuite, fakeTest } from './fakes.ts';

/** A given step, as recorded; `in` names the fixture that narrated it. */
interface Narrated {
  text: string;
  in?: string;
}

const given = (text: string): CapturedStep => ({
  phase: 'given',
  narration: { parts: [{ kind: 'literal', value: text }] },
  children: [],
  attachments: [],
});

/** A result whose setup narrated `steps`, in `worker` as the `nth` test to start there. */
function ran(worker: number, nth: number, steps: Narrated[], silent: string[] = []): TestResult {
  const recorded = steps.map((step) => given(step.text));
  const tree = steps.map((step, i): TestStep => {
    const line = fakeStep('test.step', stepTitle('given', recorded[i]?.narration ?? { parts: [] }));
    return step.in ? fakeStep('fixture', step.in, { steps: [line], line: 1 }) : line;
  });
  const unnarrated = silent.map((name) => fakeStep('fixture', name, { line: 1 }));
  return fakeResult(
    {
      workerIndex: worker,
      startTime: new Date(nth),
      steps: [fakeStep('hook', 'Before Hooks', { steps: [...unnarrated, ...tree] })],
    },
    { file: 'C:/suite/coffee.spec.ts', recorded: { steps: recorded, unread: [] }, mirrored: {} },
  );
}

/** The tests of one loop, which share its scenario(…). */
function loop(...results: TestResult[]): FakeTest[] {
  return results.map((result, i) => ({
    title: `Paying ${String(i)}`,
    details: ((_title: string, details: ReturnType<typeof scenario>) => details)(
      `Paying ${String(i)}`,
      scenario({ row: { euros: i } }),
    ),
    results: [result],
  }));
}

const texts = ({ recorded }: ScenarioResult) =>
  recorded?.steps.map((step) => stepTitle(step.phase, step.narration).replace('Given ', ''));
const narrated = (tests: FakeTest[]) =>
  scenarioResults(fakeSuite(...tests.map(fakeTest)), 'C:/suite').map(texts);

const tank = { text: 'a full tank', in: 'tank' };
const beans = { text: 'beans', in: 'beans' };
const cup = { text: 'a cup', in: 'cup' };
const clean = { text: 'a clean machine' };

describe("a worker fixture's given steps", () => {
  test('are in every case of a table, where the fixture narrated them', () => {
    const cases = loop(ran(0, 1, [clean, tank, cup]), ran(0, 2, [clean, cup]));
    const all = ['a clean machine', 'a full tank', 'a cup'];
    expect(narrated(cases)).toEqual([all, all]);
  });

  test("are a case's own worker's, where another scenario was the first to use it there", () => {
    const other = { title: 'Emptying', results: [ran(1, 1, [{ ...tank, text: 'tank 1' }])] };
    const cases = loop(ran(0, 1, [{ ...tank, text: 'tank 0' }, cup]), ran(1, 2, [cup]));
    expect(narrated([other, ...cases])).toEqual([
      ['tank 1'],
      ['tank 0', 'a cup'],
      ['tank 1', 'a cup'],
    ]);
  });

  test("are another case's, where a test without scenario(…) was the first", () => {
    const plain = { title: 'plain', details: null, results: [ran(1, 1, [], ['tank'])] };
    const cases = loop(ran(0, 1, [tank, cup]), ran(1, 2, [cup]));
    expect(narrated([plain, ...cases])).toEqual([
      ['a full tank', 'a cup'],
      ['a full tank', 'a cup'],
    ]);
  });

  test('read in one order, whichever each worker set up first', () => {
    const before = [ran(0, 1, [], ['beans']), ran(1, 1, [], ['tank'])].map((result, i) => ({
      title: `plain ${String(i)}`,
      details: null,
      results: [result],
    }));
    const cases = loop(ran(0, 2, [tank, cup]), ran(1, 2, [beans, cup]));
    const all = ['a full tank', 'beans', 'a cup'];
    expect(narrated([...before, ...cases])).toEqual([all, all]);
  });

  test('stay out of a case whose worker had not set the fixture up', () => {
    const cases = loop(ran(0, 1, [tank, cup]), ran(1, 1, [cup]), ran(0, 0, [cup]));
    expect(narrated(cases)).toEqual([['a full tank', 'a cup'], ['a cup'], ['a cup']]);
  });

  test('are neither lost nor added where a case stopped before their place', () => {
    const cases = loop(
      ran(0, 1, [clean, tank, cup]),
      ran(0, 2, [clean, cup]),
      ran(0, 3, []),
      ran(1, 1, [tank]),
    );
    expect(narrated(cases).slice(2)).toEqual([[], ['a full tank']]);
  });

  test('stay where they are while every case narrated them itself', () => {
    const cases = loop(ran(0, 1, [tank, cup]), ran(1, 1, [tank, cup]));
    expect(narrated(cases)).toEqual([
      ['a full tank', 'a cup'],
      ['a full tank', 'a cup'],
    ]);
  });
});
