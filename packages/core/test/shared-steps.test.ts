import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  currentRecorder,
  endBlockSetup,
  enterBody,
  finishBlock,
  finishTest,
  pendTest,
  settleTest,
  startBlock,
  startTest,
} from '../src/record/recorder.ts';
import { attach, Given, When } from '../src/record/steps.ts';
import { outline } from './recorder-support.ts';

const BLOCKS = ['file', 'outer', 'inner', 'left', 'right'];

afterEach(() => {
  if (currentRecorder()) finishTest(false);
  for (const id of BLOCKS) finishBlock(id);
  settleTest();
  vi.restoreAllMocks();
});

/** Runs one scenario's test: its beforeEach given, then its body's when. */
function scenario(name: string): string[] {
  startTest({ testId: name, name, scenario: true, row: null });
  Given`${name} is set up`;
  enterBody();
  When`${name} runs`;
  return outline(finishTest(false)?.steps ?? []);
}

/** A block whose beforeAll hooks narrate `given` and end. */
function block(id: string, parentId: string | null, given?: string): void {
  startBlock(id, parentId, id);
  if (given) Given`${given}`;
  endBlockSetup();
}

function warnings() {
  return vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
}

describe('a Given in a beforeAll hook', () => {
  test('leads every scenario of its block, before its own steps', () => {
    block('file', null, 'a coffee machine');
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
    block('file', null, 'a coffee machine');
    block('outer', 'file', 'a full tank');
    block('inner', 'outer', 'an empty cup');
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
    startBlock('file', null, 'file');
    expect(() => {
      When`I buy too early`;
    }).toThrow(
      'Given.js: a when step before the test body ("I buy too early"), in a beforeAll hook. Setup narrates given steps only: Given`…`.',
    );
  });
});

describe("a block's setup", () => {
  test('ends with its beforeAll hooks, so an afterAll step is refused though no test ran', () => {
    block('file', null);
    expect(() => {
      Given`a cleaned machine`;
    }).toThrow(
      'Given.js: a step ("a cleaned machine") in an afterAll hook, or from a promise that outlived its test. Narrate setup in a before hook and the rest in the test body.',
    );
    expect(() => {
      attach('Log', 'x');
    }).toThrow(
      'Given.js: attach() in an afterAll hook, or from a promise that outlived its test. Attach in the test body.',
    );
  });
});

describe('concurrent blocks', () => {
  test('record no shared steps and warn once', () => {
    const emit = warnings();
    block('file', null);
    startBlock('left', 'file', 'left');
    Given`the left machine`;
    startBlock('right', 'file', 'right');
    Given`the right machine`;
    Given`another right machine`;
    endBlockSetup();
    endBlockSetup();
    expect(scenario('right test')).toEqual(['given right test is set up', 'when right test runs']);
    expect(emit.mock.calls.map((call) => String(call[0]))).toEqual([
      "Given.js: steps in the beforeAll hook of a concurrent block record nothing; its hooks run at once with a sibling's.",
    ]);
  });

  test("a scenario starting while a sibling block's beforeAll hooks run fails, and records nothing", () => {
    const emit = warnings();
    block('file', null);
    block('left', 'file');
    startBlock('right', 'file', 'right');
    expect(() => {
      startTest({ testId: 'left test', name: 'left > a test', scenario: true, row: null });
    }).toThrow(
      `Given.js: test "left > a test" started while a block's beforeAll hooks were still running in this worker.`,
    );
    Given`the right machine`;
    expect(emit).not.toHaveBeenCalled();
    expect(currentRecorder()?.testId).toBe('left test');
    expect(finishTest(false)).toBeNull();
  });

  test('a block starting while a scenario runs fails the scenario, which records nothing', () => {
    block('file', null);
    startTest({ testId: 'first', name: 'the first test', scenario: true, row: null });
    enterBody();
    expect(() => {
      startBlock('right', 'file', 'the right block');
    }).toThrow(
      'Given.js: block "the right block" started while test "the first test" was still running in this worker.',
    );
    Given`the right machine`;
    When`the first goes on`;
    expect(currentRecorder()?.testId).toBe('first');
    expect(finishTest(false)).toBeNull();
    endBlockSetup();
    expect(scenario('right test')).toEqual(['given right test is set up', 'when right test runs']);
  });
});

describe('with no block running', () => {
  test('a step outside any test records nothing and warns, as before', () => {
    const emit = warnings();
    Given`a module top level`;
    expect(String(emit.mock.calls[0]?.[0])).toContain('a step outside any test records nothing');
  });
});

describe('a test an overlapping one interrupted', () => {
  test('goes on unrecorded: its steps record nothing and raise nothing until it finishes', () => {
    const emit = warnings();
    block('file', null);
    startTest({ testId: 'first', name: 'first', scenario: true, row: null });
    expect(() => {
      startTest({ testId: 'second', name: 'second', scenario: true, row: null });
    }).toThrow('test.concurrent');
    enterBody();
    expect(() => {
      Given`a slow start`;
    }).not.toThrow();
    expect(emit).not.toHaveBeenCalled();
    expect(currentRecorder()?.testId).toBe('first');
    expect(finishTest(false)).toBeNull();
  });

  test('keeps a third scenario starting beside it from recording its steps', () => {
    block('file', null);
    startTest({ testId: 'first', name: 'first', scenario: true, row: null });
    expect(() => {
      startTest({ testId: 'second', name: 'second', scenario: true, row: null });
    }).toThrow('test.concurrent');
    expect(() => {
      startTest({ testId: 'third', name: 'third', scenario: true, row: null });
    }).toThrow('test.concurrent');
    enterBody();
    Given`the first goes on`;
    expect(currentRecorder()?.testId).toBe('first');
    expect(finishTest(false)).toBeNull();
  });
});

describe('a test about to start', () => {
  test('leaves its aroundEach steps unrecorded, with a warning, until it settles', () => {
    const emit = warnings();
    block('file', null);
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
    }).toThrow('Given.js: a step ("a cleaned machine") in an afterAll hook');
  });
});
