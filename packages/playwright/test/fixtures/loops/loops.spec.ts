import { expect } from '@playwright/test';
import { Given, named, scenario, test, Then, When } from '@given-js/playwright';

const rows = [named('a-euro-short', { euros: 1, served: false }), { euros: 2, served: true }];

for (const row of rows) {
  const { euros, served } = row;
  test(`Paying ${euros} euros, coffee ${served ? 'served' : 'refused'}`, scenario({ row }), () => {
    When`I pay ${euros} €`;
    const change = euros * 100 - 200;
    Then`the coffee ${served ? 'is served' : 'is refused'}, ${change} cents over`;
    expect(euros >= 2).toBe(served);
  });
}

[{ cups: 1 }, { cups: 3 }].forEach(({ cups }) => {
  test.describe(() => {
    test.beforeEach(() => {
      Given`${cups} cups`;
    });
    test(`Rinsing ${cups} cups`, scenario({ row: { cups } }), () => {
      When`I rinse them`;
    });
  });
});

// Playwright runs the hooks after one that failed, so the second case lacks a step in the middle.
[{ liters: 2 }, { liters: 0 }].forEach(({ liters }) => {
  test.describe(() => {
    test.beforeEach(() => {
      if (liters === 0) throw new Error('no water');
      Given`a filled tank`;
    });
    test.beforeEach(() => {
      Given`a clean cup`;
    });
    test(`Boiling ${liters} liters`, scenario({ row: { liters } }), () => {
      When`I boil ${liters} liters`;
    });
  });
});

for (const { size } of [{ size: 'small' }, { size: 'large' }]) {
  test.describe(`a ${size} cup`, () => {
    test(`fills ${size}`, scenario({ row: { size } }), () => {
      When`I fill ${size}`;
    });
  });
}

for (const beans of ['robusta', 'arabica']) {
  test(`Grinding ${beans}`, scenario(), () => {
    When`I grind ${beans}`;
  });
  test(`Roasting ${beans}`, scenario({ row: { beans }, groupCases: false }), () => {
    When`I roast ${beans}`;
  });
  narrated(`Brewing ${beans}`, beans);
}

function narrated(title: string, beans: string) {
  test(title, scenario({ row: { beans } }), () => {
    When`I brew ${beans}`;
  });
}

for (const { sugars } of [{ sugars: 1 }, { sugars: 2 }]) {
  test(
    `Stirring ${sugars} sugars`,
    {
      ...scenario({ row: { sugars } }),
      annotation: [scenario({ row: { sugars } }).annotation, { type: 'issue', description: '7' }],
    },
    () => {
      When`I stir in ${sugars}`;
    },
  );
}

for (const { grams } of [{ grams: 7 }, { grams: 9 }]) {
  test.skip(`Weighing ${grams} g`, scenario({ row: { grams } }), () => {});
}
