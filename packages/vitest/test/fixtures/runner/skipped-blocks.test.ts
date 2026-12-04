import { aroundEach, beforeAll, describe, test } from 'vitest';
import { Given, scenario, When } from '../../../src/index.ts';

describe.skip('a skipped block', () => {
  test('skipped', () => undefined);
});

describe.todo('a todo block');

describe('after them', () => {
  beforeAll(() => {
    Given`a full tank`;
  });
  test('still led by its block', scenario(), () => {
    When`I buy a coffee`;
  });
});

describe('an aroundEach hook', () => {
  aroundEach(async (runTest) => {
    Given`a transaction`;
    await runTest();
    Given`a rolled back transaction`;
  });
  test('first around', scenario(), () => {
    When`I buy a coffee`;
  });
  test('second around', scenario(), () => {
    When`I buy another`;
  });
});
