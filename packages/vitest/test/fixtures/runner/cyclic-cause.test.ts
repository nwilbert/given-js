import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test('fails with an error that caused itself', scenario(), () => {
  When`I pay`;
  const error = new Error('sold out');
  error.cause = error;
  throw error;
});
