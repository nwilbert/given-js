import { afterEach, describe, expect, test, vi } from 'vitest';
import { type CapturedNarration, type CapturedStep, narrationText } from '../src/capture.ts';
import {
  currentRecorder,
  enterBody,
  enterTeardown,
  finishTest,
  startTest,
  warnOnce,
} from '../src/recorder.ts';

function text(value: string): CapturedNarration {
  return { parts: [{ kind: 'literal', value }] };
}

/** Each step as `phase text`, children indented. */
function outline(steps: CapturedStep[], depth = 0): string[] {
  return steps.flatMap((s) => [
    `${'  '.repeat(depth)}${s.phase} ${narrationText(s.narration)}`,
    ...outline(s.children, depth + 1),
  ]);
}

function recorder() {
  const r = currentRecorder();
  if (!r) throw new Error('no recorder');
  return r;
}

/** A scenario's test, in its body. */
function start(): void {
  startTest({ testId: 't1', scenario: true, row: null });
  enterBody();
}

afterEach(() => {
  if (currentRecorder()) finishTest(false);
});

describe('step lines', () => {
  test('each line closes the one before it', () => {
    start();
    recorder().openLine('given', text('a machine'));
    recorder().openLine('when', text('I buy'));
    recorder().openLine('then', text('it is sold'));
    expect(outline(finishTest(false)?.steps ?? [])).toEqual([
      'given a machine',
      'when I buy',
      'then it is sold',
    ]);
  });

  test('When…Then records the then after the when', () => {
    start();
    recorder().openLine('when', text('I try'));
    recorder().chainThen(text('it refuses'));
    expect(outline(finishTest(false)?.steps ?? [])).toEqual(['when I try', 'then it refuses']);
  });

  test('When…Then keeps only the when when an error escapes it', () => {
    start();
    recorder().openLine('when', text('I try'));
    recorder().chainThen(text('it refuses'));
    expect(outline(finishTest(true)?.steps ?? [])).toEqual(['when I try']);
  });

  test('When…Then followed by another line keeps both', () => {
    start();
    recorder().openLine('when', text('I try'));
    recorder().chainThen(text('it refuses'));
    recorder().openLine('then', text('nothing changed'));
    expect(outline(finishTest(true)?.steps ?? [])).toEqual([
      'when I try',
      'then it refuses',
      'then nothing changed',
    ]);
  });
});

describe('helpers', () => {
  test('a helper of the same phase nests in the open step, and lines inside it nest too', () => {
    start();
    recorder().openLine('when', text('I order'));
    recorder().runHelper('when', text('I insert 2 coins'), () => {
      recorder().openLine('when', text('the coin drops'));
    });
    recorder().openLine('then', text('I get a coffee'));
    expect(outline(finishTest(false)?.steps ?? [])).toEqual([
      'when I order',
      '  when I insert 2 coins',
      '    when the coin drops',
      'then I get a coffee',
    ]);
  });

  test('the step open before a helper call is open again after it', () => {
    start();
    recorder().openLine('when', text('I order'));
    recorder().runHelper('when', text('I insert 2 coins'), () => undefined);
    recorder().runHelper('when', text('I press the button'), () => undefined);
    expect(outline(finishTest(false)?.steps ?? [])).toEqual([
      'when I order',
      '  when I insert 2 coins',
      '  when I press the button',
    ]);
  });

  test('a helper of another phase follows as a sibling', () => {
    start();
    recorder().openLine('when', text('I look'));
    recorder().runHelper('then', text('it shows READY'), () => undefined);
    expect(outline(finishTest(false)?.steps ?? [])).toEqual(['when I look', 'then it shows READY']);
  });

  test('a step of another phase inside a helper throws', () => {
    start();
    expect(() => {
      recorder().runHelper('when', text('I order'), () => {
        recorder().openLine('then', text('too early'));
      });
    }).toThrow('a then step inside a when helper');
  });

  test('a helper returns what its function returns, a promise included', async () => {
    start();
    expect(recorder().runHelper('when', text('sync'), () => 1)).toBe(1);
    await expect(
      recorder().runHelper('when', text('async'), () => Promise.resolve(2)),
    ).resolves.toBe(2);
  });

  test('two helpers under Promise.all are siblings', async () => {
    start();
    const pay = (ms: number) =>
      recorder().runHelper('when', text(`I pay ${String(ms)}`), async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        recorder().openLine('when', text(`paid ${String(ms)}`));
      });
    recorder().openLine('when', text('I pay twice'));
    await Promise.all([pay(20), pay(5)]);
    expect(outline(finishTest(false)?.steps ?? [])).toEqual([
      'when I pay twice',
      '  when I pay 20',
      '    when paid 20',
      '  when I pay 5',
      '    when paid 5',
    ]);
  });
});

describe('attach', () => {
  test('attaches to the open step', () => {
    start();
    recorder().openLine('then', text('it shows'));
    recorder().attach({ label: 'State', content: '{}', contentType: 'json' });
    expect(finishTest(false)?.steps[0]?.attachments).toEqual([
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
    startTest({ testId: 't2', scenario: false, row: null });
    expect(currentRecorder()?.scenario).toBe(false);
    expect(finishTest(false)).toBeNull();
  });

  test('an attempt starting while a test is current names test.concurrent', () => {
    start();
    expect(() => {
      start();
    }).toThrow('test.concurrent');
  });

  test('two tests without scenario may overlap, the later one current', () => {
    startTest({ testId: 'plain1', scenario: false, row: null });
    startTest({ testId: 'plain2', scenario: false, row: null });
    expect(currentRecorder()?.testId).toBe('plain2');
  });

  test('a test without scenario overlapping a scenario, or the reverse, names test.concurrent', () => {
    startTest({ testId: 'plain', scenario: false, row: null });
    expect(() => {
      start();
    }).toThrow('test.concurrent');
    start();
    expect(() => {
      startTest({ testId: 'plain', scenario: false, row: null });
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
    startTest({ testId: 't3', scenario: true, row: null });
    recorder().openLine('given', text('a machine'));
    expect(() => {
      recorder().openLine('when', text('I buy'));
    }).toThrow(
      'Given.js: a when step before the test body ("I buy"), in a beforeEach hook. Setup narrates given steps only: Given`…`.',
    );
    expect(() => {
      recorder().runHelper('then', text('it is sold'), () => undefined);
    }).toThrow('Given.js: a then step before the test body ("it is sold")');
    expect(outline(finishTest(false)?.steps ?? [])).toEqual(['given a machine']);
  });

  test('the body records every phase', () => {
    startTest({ testId: 't4', scenario: true, row: null });
    enterBody();
    recorder().openLine('when', text('I buy'));
    recorder().openLine('then', text('it is sold'));
    expect(outline(finishTest(false)?.steps ?? [])).toEqual(['when I buy', 'then it is sold']);
  });

  test('teardown refuses every step and attachment', () => {
    start();
    recorder().openLine('when', text('I buy'));
    enterTeardown();
    const message =
      'Given.js: a step after the test body ("the machine is cleaned"), in an afterEach hook, an onTestFinished callback, a cleanup or a fixture\'s teardown. Narrate it in the body.';
    expect(() => {
      recorder().openLine('given', text('the machine is cleaned'));
    }).toThrow(message);
    expect(() => {
      recorder().runHelper('given', text('the machine is cleaned'), () => undefined);
    }).toThrow(message);
    expect(() => {
      recorder().attach({ label: 'Log', content: 'x', contentType: 'text' });
    }).toThrow(
      "Given.js: attach() after the test body, in an afterEach hook, an onTestFinished callback, a cleanup or a fixture's teardown. Attach in the body.",
    );
    expect(outline(finishTest(false)?.steps ?? [])).toEqual(['when I buy']);
  });

  test('stages act on the current test only, and do nothing without one', () => {
    expect(() => {
      enterBody();
      enterTeardown();
    }).not.toThrow();
  });
});
