import { afterEach, describe, expect, test, vi } from 'vitest';
import { type CapturedStep, narrationText } from '../src/capture.ts';
import {
  currentRecorder,
  enterBody,
  finishBlock,
  finishTest,
  pendTest,
  settleTest,
  startBlock,
  startTest,
} from '../src/recorder.ts';
import { attach, Given, When } from '../src/steps.ts';

const BLOCKS = ['file', 'outer', 'inner', 'left', 'right'];

afterEach(() => {
  if (currentRecorder()) finishTest(false);
  for (const id of BLOCKS) finishBlock(id);
  vi.restoreAllMocks();
});

function outline(steps: CapturedStep[] | undefined): string[] {
  return (steps ?? []).map((s) => `${s.phase} ${narrationText(s.narration)}`);
}

/** Runs one scenario's test: its beforeEach given, then its body's when. */
function scenario(name: string): string[] {
  startTest({ testId: name, scenario: true, row: null });
  Given`${name} is set up`;
  enterBody();
  When`${name} runs`;
  return outline(finishTest(false)?.steps);
}

describe('a Given in a beforeAll hook', () => {
  test('leads every scenario of its block, before its own steps', () => {
    startBlock('file', null);
    Given`a coffee machine`;
    expect(scenario('first')).toEqual([
      'given a coffee machine',
      'given first is set up',
      'when first runs',
    ]);
    expect(scenario('second')).toEqual([
      'given a coffee machine',
      'given second is set up',
      'when second runs',
    ]);
  });

  test('nested blocks lead outermost first, and only inside themselves', () => {
    startBlock('file', null);
    Given`a coffee machine`;
    startBlock('outer', 'file');
    Given`a full tank`;
    startBlock('inner', 'outer');
    Given`an empty cup`;
    expect(scenario('inside')).toEqual([
      'given a coffee machine',
      'given a full tank',
      'given an empty cup',
      'given inside is set up',
      'when inside runs',
    ]);
    finishBlock('inner');
    expect(scenario('outside')).toEqual([
      'given a coffee machine',
      'given a full tank',
      'given outside is set up',
      'when outside runs',
    ]);
  });

  test('a when step is refused, naming the beforeAll hook', () => {
    startBlock('file', null);
    expect(() => {
      When`I buy too early`;
    }).toThrow(
      'Given.js: a when step before the test body ("I buy too early"), in a beforeAll hook. Setup narrates given steps only: Given`…`.',
    );
  });
});

describe("a block's setup", () => {
  test('ends when a child block starts', () => {
    startBlock('file', null);
    startBlock('outer', 'file');
    finishBlock('outer');
    expect(() => {
      Given`a cleaned machine`;
    }).toThrow(
      'Given.js: a step in an afterAll hook ("a cleaned machine"), or one that outlived its test. Narrate setup in beforeAll or beforeEach, and checks in the test body.',
    );
  });

  test('ends when a test starts, so a step after it is an afterAll step', () => {
    startBlock('file', null);
    scenario('only');
    expect(() => {
      Given`a cleaned machine`;
    }).toThrow('Given.js: a step in an afterAll hook ("a cleaned machine")');
    expect(() => {
      attach('Log', 'x');
    }).toThrow(
      'Given.js: attach() in an afterAll hook, or from a promise that outlived its test. Attach in the body.',
    );
  });
});

describe('concurrent blocks', () => {
  test('record no shared steps and warn once', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    startBlock('file', null);
    startBlock('left', 'file');
    Given`the left machine`;
    startBlock('right', 'file');
    Given`the right machine`;
    Given`another right machine`;
    expect(scenario('right test')).toEqual(['given right test is set up', 'when right test runs']);
    expect(emit.mock.calls.map((call) => String(call[0]))).toEqual([
      "Given.js: steps in the beforeAll hook of a concurrent block record nothing; its hooks run at once with a sibling's.",
    ]);
  });
});

describe('with no block running', () => {
  test('a step outside any test records nothing and warns, as before', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    Given`a module top level`;
    expect(String(emit.mock.calls[0]?.[0])).toContain('a step outside any test records nothing');
  });
});

describe('a test an overlapping one interrupted', () => {
  test('goes on unrecorded: its steps record nothing and raise nothing until it finishes', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    startBlock('file', null);
    startTest({ testId: 'first', scenario: true, row: null });
    expect(() => {
      startTest({ testId: 'second', scenario: true, row: null });
    }).toThrow('test.concurrent');
    enterBody();
    expect(() => {
      Given`a slow start`;
    }).not.toThrow();
    expect(emit).not.toHaveBeenCalled();
    expect(currentRecorder()?.testId).toBe('first');
    expect(finishTest(false)).toBeNull();
  });
});

describe('a test about to start', () => {
  test('leaves its aroundEach steps unrecorded, with a warning, until it settles', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    startBlock('file', null);
    pendTest();
    Given`a transaction`;
    expect(scenario('around')).toEqual(['given around is set up', 'when around runs']);
    Given`a rolled back transaction`;
    expect(emit.mock.calls.map((call) => String(call[0]))).toEqual([
      'Given.js: a step in an aroundEach hook records nothing. Narrate setup in beforeEach, and checks in the test body.',
    ]);
    settleTest();
    expect(() => {
      Given`a cleaned machine`;
    }).toThrow('Given.js: a step in an afterAll hook ("a cleaned machine")');
  });
});
