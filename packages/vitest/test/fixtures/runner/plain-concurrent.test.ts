import { test } from 'vitest';

test.concurrent('plain, runs first', async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
});

test.concurrent('plain, starts while the first runs', () => {});
