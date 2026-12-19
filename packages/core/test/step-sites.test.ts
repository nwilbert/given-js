// Drives the worker's settings, so it runs without Given.js (WORKER_STATE_TESTS).
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import type { CapturedCase, CapturedStep } from '../src/capture.ts';
import { enterBody, startTest } from '../src/record/recorder.ts';
import { Given, Then, When } from '../src/record/steps.ts';
import { posix } from '../src/paths.ts';
import { configure } from '../src/settings.ts';
import { siteIn } from '../../../test/source-site.ts';
import { finishCurrent } from './recorder-support.ts';

const FILE = fileURLToPath(import.meta.url);

function record(body: () => void): CapturedCase {
  startTest({ testId: 'sites', name: 'sites', scenario: true, row: null });
  enterBody();
  body();
  const recorded = finishCurrent();
  if (!recorded) throw new Error('nothing recorded');
  return recorded;
}

/** Each step's line, children after their parent. */
function lines(steps: CapturedStep[]): (number | undefined)[] {
  return steps.flatMap((s) => [s.site?.line, ...lines(s.children)]);
}

function lineOf(needle: string): number {
  return siteIn(FILE, needle).line;
}

afterEach(() => {
  finishCurrent();
  configure({});
});

describe('with the lint on', () => {
  test('every kind of step records where it was written', () => {
    configure({ sites: true });
    const coins = 2;
    const shows = Then.helper('it shows {n} coins', (n: number) => n);
    const recorded = record(() => {
      Given`a machine with ${coins} coins`; // template line
      Given('a cup'); // plain line
      When`I buy`.Then`it pours`; // chained line
      shows(coins); // helper call
    });
    expect(lines(recorded.steps)).toEqual([
      lineOf('// template line'),
      lineOf('// plain line'),
      lineOf('// chained line'),
      lineOf('// chained line'),
      lineOf('// helper call'),
    ]);
    expect(posix(recorded.steps[0]?.site?.file ?? '')).toBe(posix(FILE));
  });

  test('a line a loop runs again records the same site', () => {
    configure({ sites: true });
    const recorded = record(() => {
      for (let i = 0; i < 2; i++) Then`check ${i}`; // looped line
    });
    expect(lines(recorded.steps)).toEqual([lineOf('// looped line'), lineOf('// looped line')]);
  });
});

describe('with the lint off', () => {
  test('no step carries a site', () => {
    configure({});
    const insert = When.helper('I insert {n} coins', (n: number) => n);
    const recorded = record(() => {
      Given`a machine`;
      Given('a cup');
      When`I buy`.Then`it pours`;
      insert(2);
    });
    const keys = (steps: CapturedStep[]): string[] =>
      steps.flatMap((s) => [...Object.keys(s), ...keys(s.children)]);
    expect(keys(recorded.steps)).not.toContain('site');
  });
});
