import { test } from 'vitest';
import { Given, scenario } from '../../../src/index.ts';

test('narrates a number', scenario(), () => {
  Given(42 as unknown as string);
});
