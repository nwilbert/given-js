import { afterAll, beforeAll, describe, test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

afterAll(() => {
  throw new Error('cleanup failed');
});

test('passes', scenario(), () => {
  When`I pay`;
});

test.skip('skipped', scenario(), () => {
  When`never runs`;
});

test.todo('to do', scenario());

test('skips itself', scenario(), ({ skip }) => {
  skip('not today');
});

describe.skip('a skipped block', () => {
  test('never runs', scenario(), () => {
    When`unreachable`;
  });
});

describe('a failing beforeAll', () => {
  beforeAll(() => {
    throw new Error('database down');
  });
  test('never runs', scenario(), () => {
    When`unreachable`;
  });
  test.skip('skipped anyway', scenario(), () => {
    When`unreachable`;
  });
  describe('a nested block', () => {
    test('never runs either', scenario(), () => {
      When`unreachable`;
    });
  });
});
