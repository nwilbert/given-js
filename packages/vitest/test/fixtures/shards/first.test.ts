import { beforeAll, expect, test } from 'vitest';
import { cases, Given, scenario, Then, When } from '../../../src/index.ts';

beforeAll(() => {
  Given`a coffee machine`;
});

test.for(
  cases([
    { euros: 1, served: false },
    { euros: 2, served: true },
  ]),
)('Paying for a coffee', scenario(), ({ euros, served }) => {
  When`I pay ${euros} €`;
  Then`the coffee ${served ? 'is served' : 'is refused'}`;
  expect(euros >= 2).toBe(served);
});
