import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { claimScenario } from '../src/record/rows.ts';
import { GivenError } from '../src/errors.ts';
import {
  endBlockSetup,
  enterBody,
  enterTeardown,
  finishBlock,
  startBlock,
  startTest,
} from '../src/record/running.ts';
import type { CallSite } from '../src/capture.ts';
import { attach, Then, When } from '../src/record/steps.ts';
import { finishCurrent } from './recorder-support.ts';

afterEach(() => {
  finishCurrent();
  finishBlock('file');
});

/** What `fn` throws, which must be a GivenError. */
function refusal(fn: () => unknown): string {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(GivenError);
  const { message } = thrown as GivenError;
  return message;
}

function start(name = 'a test'): void {
  startTest({ testId: name, name, scenario: true, row: null });
}

describe('every mistake Given.js refuses is a GivenError', () => {
  test('a step of the wrong stage, or after the body', () => {
    start();
    expect(
      refusal(() => {
        When`too early`;
      }),
    ).toContain('before the test body');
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
    ).toContain('are no PNG, JPEG, GIF or WebP image');
  });

  test('tests and blocks overlapping in one worker', () => {
    startBlock('file', null, 'file');
    expect(
      refusal(() => {
        start('inner');
      }),
    ).toContain('beforeAll hooks were still running');
    finishCurrent();
    endBlockSetup();
    start('first');
    expect(
      refusal(() => {
        start('second');
      }),
    ).toContain('test.concurrent');
    finishCurrent();
    start('first');
    expect(
      refusal(() => {
        startBlock('block', 'file', 'block');
      }),
    ).toContain('test.concurrent');
    finishBlock('block');
  });

  test('rows that are not objects of the same keys, or not where they belong', () => {
    const rows = [{ euros: 1 }];
    expect(refusal(() => claimScenario(null, [[1]]))).toContain('objects with the same keys');
    expect(
      refusal(() => claimScenario(siteIn('plain(scenario({ rows }));', 'scenario'), rows)),
    ).toContain('and this test has none');
    const unnamed = siteIn("test.for(rows)('Paying', scenario(), () => {});", 'scenario');
    expect(refusal(() => claimScenario(unnamed))).toContain('name the rows of this test.for(…)');
  });
});

/** The call site of `callee` in a file holding `source`. */
function siteIn(source: string, callee: string): CallSite {
  const file = join(mkdtempSync(join(tmpdir(), 'given-errors-')), 'suite.test.ts');
  writeFileSync(file, source);
  return { file, line: 1, column: source.indexOf(callee) + 1 };
}
