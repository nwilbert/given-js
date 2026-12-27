import { scenario, test, When } from '@given-js/playwright';
import { Guest, Room } from './language.ts';

const MAX = 3;

test(`A ${Guest.l} books ${MAX} ${Room.l.s}`, scenario(), () => {
  When`I book`;
});

test.skip(`A ${Guest('client')} waits`, scenario(), () => {});

for (const { nights, paid } of [
  { nights: 1, paid: true },
  { nights: 2, paid: false },
]) {
  test(
    `A ${Guest.l} stays ${nights} nights and ${paid ? 'pays' : 'owes'}`,
    {
      ...scenario({ row: { nights, paid } }),
      annotation: [scenario({ row: { nights, paid } }).annotation, { type: 'issue', description: '7' }],
    },
    () => {
      When`I stay ${nights} nights`;
    },
  );
}
