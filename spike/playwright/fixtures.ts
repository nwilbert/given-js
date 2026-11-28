import { test as base } from '@playwright/test';
import { begin, end, Given } from './recorder.ts';

export const CASE_ATTACHMENT = '_given-js.case';

export const test = base.extend<{ givenCase: undefined }, { workerThing: string }>({
  givenCase: [
    async ({}, use, testInfo) => {
      begin(testInfo);
      await use(undefined);
      const recorded = end();
      await testInfo.attach(CASE_ATTACHMENT, {
        body: JSON.stringify({ workerTestId: testInfo.testId, retry: testInfo.retry, ...recorded }),
        contentType: 'application/json',
      });
    },
    { auto: true },
  ],
  workerThing: [
    async ({}, use) => {
      Given`a worker-scoped fixture's step`;
      await use('thing');
    },
    { scope: 'worker' },
  ],
});
