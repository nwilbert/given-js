import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test('a scenario', scenario(), () => {
  When`I pay`;
});
