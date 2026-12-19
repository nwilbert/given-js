import { beforeEach, expect, test } from 'vitest';
import { attach, Given, scenario, Then, When } from '@given-js/vitest';

let machine: { coffees: number };

beforeEach(() => {
  Given`a coffee machine with 10 coffees`;
  machine = { coffees: 10 };
});

test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
  When`I buy a coffee`;
  machine.coffees -= 1;
  Then`the machine has ${machine.coffees} coffees left`;
  expect(machine.coffees).toBe(9);
  attach('Machine state', machine);
});
