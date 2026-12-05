import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest';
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

describe('a block whose setup fails', () => {
  beforeAll(() => {
    throw new Error('the machine is broken');
  });
  afterAll(() => {
    Given`a repaired machine`;
  });
  test('never runs', scenario(), () => undefined);
});

describe.concurrent('concurrent blocks', () => {
  describe('left', () => {
    beforeAll(() => {
      Given`the left machine`;
    });
    test('left test', scenario(), () => {
      When`I use the left machine`;
    });
  });
  describe('right', () => {
    beforeAll(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      Given`the right machine`;
    });
    test('right test', scenario(), () => {
      When`I use the right machine`;
    });
  });
});
