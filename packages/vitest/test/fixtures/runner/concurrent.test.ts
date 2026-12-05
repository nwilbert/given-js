import { test } from 'vitest';
import { Given, scenario } from '../../../src/index.ts';

test.concurrent('runs first', scenario(), async () => {
  Given`a slow start`;
  await new Promise((resolve) => setTimeout(resolve, 50));
});

test.concurrent('starts while the first runs', scenario(), () => {
  Given`a quick start`;
});

test.concurrent('starts third', scenario(), async () => {
  Given`a third start`;
  await new Promise((resolve) => setTimeout(resolve, 100));
});
