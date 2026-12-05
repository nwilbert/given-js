import { afterAll, describe, test } from 'vitest';
import { Given, scenario } from '../../../src/index.ts';

describe('a block that narrates too late', () => {
  afterAll(() => {
    Given`a cleaned machine`;
  });

  test('passes', scenario(), () => {
    Given`a machine`;
  });
});
