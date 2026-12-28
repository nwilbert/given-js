import { Given, scenario, When } from '@given-js/playwright';
import { descale, test } from './fixtures.ts';

test.beforeEach(() => {
  Given`a clean machine`;
});

// Uses one of the two, so the next test sets up only the other.
test('plain', ({ beans }) => {
  void beans;
});

for (const { euros } of [{ euros: 1 }, { euros: 2 }, { euros: 3 }]) {
  test(`Paying ${euros}`, scenario({ row: { euros } }), ({ tank, cup }) => {
    void [tank, cup];
    When`I pay ${euros}`;
    if (euros === 1) throw new Error('its worker ends, and the next sets the fixtures up again');
  });
}

test('Emptying', scenario(), ({ tank }) => {
  void tank;
  When`I empty it`;
});

test.describe('rinsed', () => {
  test.beforeEach(({ tank }) => {
    void tank;
  });

  test('Rinsing', scenario(), () => {
    When`I rinse it`;
  });
});

test('Descaling', scenario(), descale);

test('Reading the gauge', scenario(), ({ tank, gauge }) => {
  void [tank, gauge];
  When`I read the gauge`;
});
