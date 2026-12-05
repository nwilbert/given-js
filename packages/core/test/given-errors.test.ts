import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { cases, claimScenario, takeUnclaimedRows } from '../src/record/cases.ts';
import { GivenError } from '../src/errors.ts';
import {
  currentRecorder,
  endBlockSetup,
  enterBody,
  enterTeardown,
  finishBlock,
  finishTest,
  startBlock,
  startTest,
} from '../src/record/recorder.ts';
import type { CallSite } from '../src/capture.ts';
import { attach, Given, Then, When } from '../src/record/steps.ts';

afterEach(() => {
  if (currentRecorder()) finishTest(false);
  finishBlock('file');
  takeUnclaimedRows();
});

/** What `fn` throws, which must be a GivenError that says it is Given.js's. */
function refusal(fn: () => unknown): string {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(GivenError);
  const { message } = thrown as GivenError;
  expect(message).toMatch(/^Given\.js: /);
  return message;
}

function start(name = 'a test'): void {
  startTest({ testId: name, name, scenario: true, row: null });
}

describe('every mistake Given.js refuses is a GivenError', () => {
  test('a step of the wrong stage, or after the body', () => {
    start();
    expect(refusal(() => When`too early`)).toContain('before the test body');
    enterBody();
    enterTeardown();
    expect(
      refusal(() => {
        Then`too late`;
      }),
    ).toContain('after the test body');
    expect(
      refusal(() => {
        attach('late', 'text');
      }),
    ).toContain('attach()');
  });

  test('a step of another phase inside a helper', () => {
    start();
    enterBody();
    const order = When.helper('I order', () => {
      Then`too early`;
    });
    expect(refusal(order)).toContain('a then step inside a when helper');
  });

  test('an attachment without an open step, with a label not text, or with bytes', () => {
    start();
    enterBody();
    expect(
      refusal(() => {
        attach('label', 'text');
      }),
    ).toContain('needs an open step');
    Then`a step`;
    expect(
      refusal(() => {
        attach(1 as unknown as string, 'text');
      }),
    ).toContain('plain text');
    expect(
      refusal(() => {
        attach('Screen', new Uint8Array([1]));
      }),
    ).toContain('images');
  });

  test('tests and blocks overlapping in one worker', () => {
    startBlock('file', null, 'file');
    expect(
      refusal(() => {
        start('inner');
      }),
    ).toContain('beforeAll hooks were still running');
    finishTest(false);
    endBlockSetup();
    start('first');
    expect(
      refusal(() => {
        start('second');
      }),
    ).toContain('test.concurrent');
    finishTest(false);
    start('first');
    expect(
      refusal(() => {
        startBlock('block', 'file', 'block');
      }),
    ).toContain('test.concurrent');
    finishBlock('block');
  });

  test("a helper's text that names no parameter, or a destructured one", () => {
    expect(refusal(() => Given.helper('{coins}', (amount: number) => amount))).toContain(
      '{coins} names no parameter',
    );
    expect(
      refusal(() => Given.helper('{amount}', ({ amount }: { amount: number }) => amount)),
    ).toContain('destructured');
  });

  test('rows that are not objects of the same keys, or that no scenario takes', () => {
    expect(refusal(() => cases([[1]]))).toContain('rows are objects');
    cases([{ euros: 1 }]);
    expect(refusal(() => cases([{ euros: 2 }]))).toContain('never taken');
    expect(takeUnclaimedRows()).toBeInstanceOf(GivenError);
    cases([{ euros: 1 }]);
    expect(refusal(() => claimScenario(siteIn('plain(scenario());', 'scenario')))).toContain(
      'a plain test',
    );
  });

  test('a test.for whose rows are not wrapped in cases(…)', () => {
    const site = siteIn("test.for([{ euros: 1 }])('Paying', scenario(), () => {});", 'scenario');
    expect(refusal(() => claimScenario(site))).toContain('in cases(…)');
  });
});

/** The call site of `callee` in a file holding `source`. */
function siteIn(source: string, callee: string): CallSite {
  const file = join(mkdtempSync(join(tmpdir(), 'given-errors-')), 'suite.test.ts');
  writeFileSync(file, source);
  return { file, line: 1, column: source.indexOf(callee) + 1 };
}
