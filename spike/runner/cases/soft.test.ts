// Spike 5: each failed expect.soft marks the step open when it failed.
import { beforeEach, describe, expect, test } from 'vitest';
import { Given } from '../recorder.ts';

const When = Given;
const Then = Given;

test('one soft failure per step', { meta: { expectSoft: { before: 0, steps: [1, 0, 1] } } }, () => {
  Given('a');
  expect.soft(1).toBe(2);
  When('b');
  expect.soft(1).toBe(1);
  Then('c');
  expect.soft(1).toBe(3);
});

test('before the first step', { meta: { expectSoft: { before: 1, steps: [0] } } }, () => {
  expect.soft(1).toBe(2);
  Given('a');
});

test('several in one step', { meta: { expectSoft: { before: 0, steps: [0, 3] } } }, () => {
  Given('a');
  When('b');
  expect.soft(1).toBe(2);
  expect.soft(2).toBe(3);
  expect.soft(3).toBe(4);
});

test('awaited soft assertions', { meta: { expectSoft: { before: 0, steps: [1, 1] } } }, async () => {
  Given('a');
  await expect.soft(Promise.resolve(1)).resolves.toBe(2);
  When('b');
  await expect.soft(Promise.reject(new Error('no'))).resolves.toBe(1);
});

test('a soft failure, then a thrown error', { meta: { expectSoft: { before: 0, steps: [1, 1] } } }, () => {
  Given('a');
  expect.soft(1).toBe(2);
  When('b');
  throw new Error('thrown in b');
});

test('the thrown error belongs to the last step', { meta: { expectSoft: { before: 0, steps: [0, 1] } } }, () => {
  Given('a');
  When('b');
  expect(1).toBe(2);
});

describe('in a beforeEach step', () => {
  beforeEach(() => {
    Given('setup');
    expect.soft(1).toBe(2);
  });
  test('the hook’s step', { meta: { expectSoft: { before: 0, steps: [1, 0] } } }, () => {
    When('b');
  });
});

let attempts = 0;
test('retried, the last attempt counts', { retry: 1, meta: { expectSoft: { before: 0, steps: [0, 1] } } }, () => {
  attempts++;
  Given('a');
  if (attempts === 1) expect.soft(1).toBe(2);
  When('b');
  expect.soft(1).toBe(2);
});
