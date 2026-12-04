import { beforeAll, beforeEach, describe, test } from 'vitest';
import { Given, scenario, When } from '../../../src/index.ts';

beforeAll(() => {
  Given`a coffee machine`;
});

test('at the top level', scenario(), () => {
  When`I buy a coffee`;
});

describe('a block', () => {
  beforeAll(() => {
    Given`a full tank`;
  });
  beforeEach(() => {
    Given`an empty cup`;
  });

  let attempts = 0;
  test('retried', { ...scenario(), retry: 1 }, () => {
    attempts += 1;
    When`attempt ${attempts}`;
    if (attempts === 1) throw new Error('first attempt fails');
  });

  test('without scenario', () => {
    When`nothing records this`;
  });

  describe('a nested block', () => {
    beforeAll(() => {
      Given`a regular customer`;
    });
    test('nested', scenario(), () => {
      When`they order their usual`;
    });
  });
});

describe.concurrent('concurrent blocks', () => {
  describe('left', () => {
    beforeAll(async () => {
      Given`the left machine`;
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    test('left test', () => undefined);
  });
  describe('right', () => {
    beforeAll(async () => {
      Given`the right machine`;
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    test('right test', () => undefined);
  });
});
