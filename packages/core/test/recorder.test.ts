import { afterEach, describe, expect, test, vi } from 'vitest';
import type { CapturedNarration } from '../src/capture.ts';
import {
  currentRecorder,
  endBlockSetup,
  enterBody,
  enterTeardown,
  finishTest,
  startTest,
  warnOnce,
} from '../src/record/running.ts';
import { finishCurrent, outline } from './recorder-support.ts';

function text(value: string): CapturedNarration {
  return { parts: [{ kind: 'literal', value }] };
}

function recorder() {
  const r = currentRecorder();
  if (!r) throw new Error('no recorder');
  return r;
}

/** A scenario's test, in its body. */
function start(): void {
  startTest({ testId: 't1', name: 't1', scenario: true, row: null });
  enterBody();
}

afterEach(() => {
  finishCurrent();
});

describe('step lines', () => {
  test('each line closes the one before it', () => {
    start();
    recorder().openLine('given', text('a machine'));
    recorder().openLine('when', text('I buy'));
    recorder().openLine('then', text('it is sold'));
    expect(outline(finishCurrent()?.steps ?? [])).toEqual([
      'given a machine',
      'when I buy',
      'then it is sold',
    ]);
  });
});

describe('attach', () => {
  test('attaches to the open step', () => {
    start();
    recorder().openLine('then', text('it shows'));
    recorder().attach({ label: 'State', content: '{}', contentType: 'json' });
    expect(finishCurrent()?.steps[0]?.attachments).toEqual([
      { label: 'State', content: '{}', contentType: 'json' },
    ]);
  });

  test('needs an open step', () => {
    start();
    expect(() => {
      recorder().attach({ label: 'State', content: '{}', contentType: 'json' });
    }).toThrow('attach() needs an open step');
  });
});

describe('the current test', () => {
  test('is null outside any test', () => {
    expect(currentRecorder()).toBeNull();
  });

  test('a test without scenario records nothing', () => {
    startTest({ testId: 't2', name: 't2', scenario: false, row: null });
    expect(currentRecorder()?.scenario).toBe(false);
    expect(finishCurrent()).toBeNull();
  });

  test('an attempt starting while a test is current names test.concurrent', () => {
    start();
    expect(() => {
      start();
    }).toThrow('test.concurrent');
  });

  test('two tests without scenario may overlap, the later one current', () => {
    startTest({ testId: 'plain1', name: 'plain1', scenario: false, row: null });
    startTest({ testId: 'plain2', name: 'plain2', scenario: false, row: null });
    expect(currentRecorder()?.testId).toBe('plain2');
  });

  test('finishing a test that no longer holds the slot leaves it to the one that does', () => {
    startTest({ testId: 'plain1', name: 'plain1', scenario: false, row: null });
    startTest({ testId: 'plain2', name: 'plain2', scenario: false, row: null });
    expect(finishTest('plain1')).toBeNull();
    expect(currentRecorder()?.testId).toBe('plain2');
  });

  test('a test without scenario overlapping a scenario, or the reverse, names test.concurrent', () => {
    startTest({ testId: 'plain', name: 'plain', scenario: false, row: null });
    expect(() => {
      start();
    }).toThrow('test.concurrent');
    finishCurrent();
    start();
    expect(() => {
      startTest({ testId: 'plain', name: 'plain', scenario: false, row: null });
    }).toThrow('test.concurrent');
  });

  test('warns once per key', () => {
    const emit = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    warnOnce('outside', 'a step outside any test records nothing');
    warnOnce('outside', 'a step outside any test records nothing');
    expect(emit).toHaveBeenCalledTimes(1);
    emit.mockRestore();
  });
});

describe("a test's stages", () => {
  test('setup records given steps and refuses a when or then, naming the beforeEach hook', () => {
    startTest({ testId: 't3', name: 't3', scenario: true, row: null });
    recorder().openLine('given', text('a machine'));
    expect(() => {
      recorder().openLine('when', text('I buy'));
    }).toThrow(
      'a when step before the test body ("I buy"), in a beforeEach hook. Setup narrates given steps only: Given`…`.',
    );
    expect(() => {
      recorder().openLine('then', text('it is sold'));
    }).toThrow('a then step before the test body ("it is sold")');
    expect(outline(finishCurrent()?.steps ?? [])).toEqual(['given a machine']);
  });

  test('the body records every phase', () => {
    startTest({ testId: 't4', name: 't4', scenario: true, row: null });
    enterBody();
    recorder().openLine('when', text('I buy'));
    recorder().openLine('then', text('it is sold'));
    expect(outline(finishCurrent()?.steps ?? [])).toEqual(['when I buy', 'then it is sold']);
  });

  test('teardown refuses every step and attachment', () => {
    start();
    recorder().openLine('when', text('I buy'));
    enterTeardown();
    const message =
      'a step ("the machine is cleaned") after the test body, in an afterEach hook, an onTestFinished callback, a cleanup or a fixture\'s teardown. Narrate setup in a before hook and the rest in the test body.';
    expect(() => {
      recorder().openLine('given', text('the machine is cleaned'));
    }).toThrow(message);
    expect(() => {
      recorder().attach({ label: 'Log', content: 'x', contentType: 'text' });
    }).toThrow(
      "attach() after the test body, in an afterEach hook, an onTestFinished callback, a cleanup or a fixture's teardown. Attach in the test body.",
    );
    expect(outline(finishCurrent()?.steps ?? [])).toEqual(['when I buy']);
  });

  test('stages act on the current test only, and do nothing without one', () => {
    expect(() => {
      enterBody();
      enterTeardown();
      endBlockSetup();
    }).not.toThrow();
  });
});
