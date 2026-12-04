import { beforeAll, describe, test } from 'vitest';
import { Given, scenario, When } from '../../../src/index.ts';

describe('a block .only filters out', () => {
  test('filtered', () => undefined);
});

describe('the block with .only', () => {
  beforeAll(() => {
    Given`a full tank`;
  });
  test.only('led by its block', scenario(), () => {
    When`I buy a coffee`;
  });
});
