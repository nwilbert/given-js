import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test('Buying a coffee', scenario(), () => {
  When`I buy a coffee`;
});
