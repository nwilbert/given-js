import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  endBlockSetup,
  enterBody,
  finishBlock,
  startBlock,
  startTest,
} from '../src/record/running.ts';
import { attach, Given, When } from '../src/record/steps.ts';
import { finishCurrent, outline } from './recorder-support.ts';

const BLOCKS = ['file', 'outer', 'inner', 'left', 'right'];

afterEach(() => {
  finishCurrent();
  for (const id of BLOCKS) finishBlock(id);
  vi.restoreAllMocks();
});

/** Runs one scenario's test: its beforeEach given, then its body's when. */
function scenario(name: string): string[] {
  startTest({ testId: name, name, scenario: true, row: null });
  Given`${name} is set up`;
  enterBody();
  When`${name} runs`;
  return outline(finishCurrent()?.steps ?? []);
}

/** A block whose beforeAll hooks narrate `given` and end. */
function block(id: string, given?: string): void {
  startBlock(id, id, false);
  if (given) Given`${given}`;
  endBlockSetup();
}

function warnings() {
  return vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
}

describe('a Given in a beforeAll hook', () => {
  test('leads every scenario of its block, before its own steps', () => {
    block('file', 'a coffee machine');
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
    block('file', 'a coffee machine');
    block('outer', 'a full tank');
    block('inner', 'an empty cup');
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
    startBlock('file', 'file', false);
    expect(() => {
      When`I buy too early`;
    }).toThrow(
      'a when step before the test body ("I buy too early"), in a beforeAll hook. Setup narrates given steps only: Given`…`.',
    );
  });
});

describe("a block's setup", () => {
  test('ends with its beforeAll hooks, so an afterAll step is refused though no test ran', () => {
    block('file');
    expect(() => {
      Given`a cleaned machine`;
    }).toThrow(
      'a step ("a cleaned machine") in an aroundEach or afterAll hook, or from a promise that outlived its test. Narrate setup in a before hook and the rest in the test body.',
    );
    expect(() => {
      attach('Log', 'x');
    }).toThrow(
      'attach() in an aroundEach or afterAll hook, or from a promise that outlived its test. Attach in the test body.',
    );
  });
});

describe('concurrent blocks', () => {
  test('record no shared steps and warn once', () => {
    const emit = warnings();
    block('file', 'a coffee machine');
    startBlock('left', 'left', true);
    Given`the left machine`;
    startBlock('right', 'right', true);
    Given`the right machine`;
    expect(emit.mock.calls.map((call) => String(call[0]))).toEqual([
      "steps in the beforeAll hook of a concurrent block record nothing; its hooks run at once with a sibling's.",
    ]);
  });
});

describe('with no block running', () => {
  test('a step outside any test records nothing and warns, as before', () => {
    const emit = warnings();
    Given`a module top level`;
    expect(String(emit.mock.calls[0]?.[0])).toContain('a step outside any test records nothing');
  });
});
