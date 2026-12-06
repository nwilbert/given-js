import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test('Paying', scenario(), () => {
  When`I pay`;
});

test('Paying', scenario(), () => {
  When`I pay again`;
});
