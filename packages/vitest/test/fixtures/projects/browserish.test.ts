import { test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

test('Clicking the buy button', scenario(), () => {
  When`I click buy`;
});
