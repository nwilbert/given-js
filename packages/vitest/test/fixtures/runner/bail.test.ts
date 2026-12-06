import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test('fails first', scenario(), () => {
  When`I pay`;
  throw new Error('jammed');
});

test('never reached', scenario(), () => {
  When`I pay again`;
});
