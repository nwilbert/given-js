import { aroundEach, beforeAll, describe, test } from 'vitest';
import { scenario, When } from '../../../src/index.ts';

/** A promise and the function that settles it, for another task to call. */
function signal(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  // The executor runs at once, so resolve is the promise's own by the return.
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

const scenarioRuns = signal();
const blockStarts = signal();

// Under maxConcurrency: 2 the block waits for a slot, which the filler frees once the scenario runs.
describe.concurrent('two at a time', () => {
  aroundEach(async (runTest, context) => {
    if (context.task.name === 'filler') {
      await scenarioRuns.promise;
      context.skip();
    }
    await runTest();
  });
  test('slow beside a block', scenario(), async () => {
    When`I wait`;
    scenarioRuns.resolve();
    await blockStarts.promise;
  });
  test('filler', () => undefined);
  describe('starts meanwhile', () => {
    beforeAll(() => {
      blockStarts.resolve();
    });
    test('inside the late block', () => undefined);
  });
});
