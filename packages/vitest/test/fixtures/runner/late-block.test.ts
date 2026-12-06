import { aroundEach, beforeAll, describe, test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

let blockStarted: () => void = () => undefined;
const started = new Promise<void>((resolve) => {
  blockStarted = resolve;
});

// Under maxConcurrency: 2 the block waits for a slot, which the filler frees while the scenario runs.
describe.concurrent('two at a time', () => {
  aroundEach(async (runTest, context) => {
    if (context.task.name === 'filler') {
      await new Promise((resolve) => setTimeout(resolve, 20));
      context.skip();
    }
    await runTest();
  });
  test('slow beside a block', scenario(), async () => {
    When`I wait`;
    await started;
  });
  test('filler', () => undefined);
  describe('starts meanwhile', () => {
    beforeAll(() => {
      blockStarted();
    });
    test('inside the late block', () => undefined);
  });
});
