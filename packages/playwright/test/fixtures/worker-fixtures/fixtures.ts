import { Given, test as base, When } from '@given-js/playwright';

export const test = base.extend<{ cup: string }, { tank: number; beans: number }>({
  tank: [
    async ({}, use) => {
      Given`a full tank`;
      await use(1000);
    },
    { scope: 'worker' },
  ],
  beans: [
    async ({}, use, { parallelIndex }) => {
      Given`beans in hopper ${parallelIndex}`;
      await use(500);
    },
    { scope: 'worker' },
  ],
  // Reaches the beans through a fixture of its own.
  cup: async ({ beans }, use) => {
    void beans;
    Given`a cup`;
    await use('cup');
  },
});

// A test function declared in another file than the test, which the reporter cannot read.
export const descale = async ({}) => {
  When`I descale it`;
};
