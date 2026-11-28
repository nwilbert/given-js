import { beforeAll, describe, test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test.fails('expected to fail, and fails', scenario(), () => {
  When`I pay with a loyalty card`;
  throw new Error('not implemented yet');
});

test.fails('expected to fail, but passes', scenario(), () => {
  When`I pay`;
});

test.skip('skipped', scenario(), () => {
  When`never runs`;
});

test.todo('to do', scenario());

test('skips itself', scenario(), ({ skip }) => {
  skip('not today');
});

describe('a failing beforeAll', () => {
  beforeAll(() => {
    throw new Error('database down');
  });
  test('never runs', scenario(), () => {
    When`unreachable`;
  });
});
