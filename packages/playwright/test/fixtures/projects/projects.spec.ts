import { named, scenario, test, When } from '@given-js/playwright';

test('Buying a coffee', scenario(), ({}, testInfo) => {
  const { name } = testInfo.project;
  When`I buy one on the ${name}`;
});

for (const row of [named('a-euro-short', { euros: 1 }), { euros: 2 }]) {
  const { euros } = row;
  test(`Paying ${euros}`, scenario({ row }), () => {
    When`I pay ${euros}`;
  });
}
