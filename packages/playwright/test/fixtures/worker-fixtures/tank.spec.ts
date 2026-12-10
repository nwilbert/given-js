import { Given, scenario, test as base, When } from '@given-js/playwright';

const test = base.extend<{ cup: string }, { tank: number; beans: number }>({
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
  cup: async ({}, use) => {
    Given`a cup`;
    await use('cup');
  },
});

test.beforeEach(() => {
  Given`a clean machine`;
});

// Uses one of the two, so the next test sets up only the other.
test('plain', ({ beans }) => {
  void beans;
});

for (const { euros } of [{ euros: 1 }, { euros: 2 }, { euros: 3 }]) {
  test(`Paying ${euros}`, scenario({ row: { euros } }), ({ tank, beans, cup }) => {
    void [tank, beans, cup];
    When`I pay ${euros}`;
    if (euros === 1) throw new Error('its worker ends, and the next sets the fixtures up again');
  });
}

test('Emptying', scenario(), ({ tank }) => {
  void tank;
  When`I empty it`;
});
