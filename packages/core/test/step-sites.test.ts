// Drives the worker's settings, so it runs without Given.js (WORKER_STATE_TESTS).
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import type { CapturedStep } from '../src/capture.ts';
import { Given, Then, When } from '../src/record/steps.ts';
import { posix } from '../src/paths.ts';
import { configure } from '../src/settings.ts';
import { siteIn } from '../../../test/source-site.ts';
import { finishCurrent, record } from './recorder-support.ts';

const FILE = fileURLToPath(import.meta.url);

/** Each step's line. */
function lines(steps: CapturedStep[]): (number | undefined)[] {
  return steps.map((s) => s.site?.line);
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
    const recorded = record(() => {
      Given`a machine with ${coins} coins`; // template line
      Given('a cup'); // plain line
      When`I buy`; // when line
      Then`it pours`; // then line
    });
    expect(lines(recorded.steps)).toEqual([
      lineOf('// template line'),
      lineOf('// plain line'),
      lineOf('// when line'),
      lineOf('// then line'),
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
    const recorded = record(() => {
      Given`a machine`;
      Given('a cup');
      When`I buy`;
      Then`it pours`;
    });
    expect(recorded.steps.flatMap((s) => Object.keys(s))).not.toContain('site');
  });
});
