import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

const pays = () => {
  When`I pay`;
};
const isRefused = () => {
  When`I pay`;
  throw new Error('card refused');
};

describe('a soft failure in beforeEach', () => {
  beforeEach(() => {
    expect.soft('low').toBe('full');
  });
  test('passes', scenario(), pays);
  test('fails', scenario(), isRefused);
  test.fails('expected to fail, but passes', scenario(), pays);
  test.fails('expected to fail, and fails', scenario(), isRefused);
});

describe('a failing afterEach', () => {
  afterEach(() => {
    throw new Error('teardown broke');
  });
  test('passes', scenario(), pays);
  test('fails', scenario(), isRefused);
  test.fails('expected to fail, but passes', scenario(), pays);
  test.fails('expected to fail, and fails', scenario(), isRefused);
});
