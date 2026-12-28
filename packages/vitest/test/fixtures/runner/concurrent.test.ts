import { describe, test } from 'vitest';
import { Given, scenario } from '../../../src/index.ts';

test.concurrent('in test.concurrent', scenario(), () => {
  Given`a machine`;
});

describe.concurrent('a concurrent block', () => {
  test('alone in it', { ...scenario(), concurrent: false }, () => {
    Given`a machine`;
  });
});

test('opted out', { ...scenario(), concurrent: false }, () => {
  Given`a machine`;
});
