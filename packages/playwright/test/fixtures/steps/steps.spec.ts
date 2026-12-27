import { test as base } from '@playwright/test';
import { fmt, Given, scenario, test as givenTest, Then, When } from '@given-js/playwright';

const test = givenTest.extend<object, { tank: number }>({
  tank: [
    async ({}, use) => {
      Given`a full tank`;
      await use(1000);
    },
    { scope: 'worker' },
  ],
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function grind(beans: string, ms: number): Promise<void> {
  await test.step(beans, async () => {
    When`I grind ${beans}`;
    await pause(ms);
    When`I tamp ${beans}`;
  });
}

test.beforeAll(() => {
  Given`shared setup`;
});

test('in parallel', scenario(), async ({ tank }) => {
  await Promise.all([grind('robusta', 20), grind('arabica', 5)]);
  Then`both are ground`;
});

test('plain', () => {});
base('untouched', () => {});

test('a price', scenario(), () => {
  Then`it costs ${fmt(1234.5, { style: 'currency', currency: 'EUR' })}`;
});
