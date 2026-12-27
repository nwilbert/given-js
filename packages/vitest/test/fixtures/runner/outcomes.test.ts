import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { Given, named, scenario, Then, When } from '../../../src/index.ts';

test('passes', scenario(), () => {
  When`I buy a coffee`;
  Then`it is served`;
});

test('not a scenario', () => {
  When`nothing records this`;
});

describe('a failing beforeEach', () => {
  beforeEach(() => {
    Given`a broken machine`;
    throw new Error('setup broke');
  });
  test('never starts', scenario(), () => {
    When`unreachable`;
  });
});

describe('a failing afterEach', () => {
  afterEach(() => {
    throw new Error('teardown broke');
  });
  test('passes, then its teardown fails', scenario(), () => {
    When`I buy a coffee`;
  });
});

test('fails in its body', scenario(), () => {
  When`a customer tries to buy`;
  Then`the machine refuses`;
  throw new Error('sold out');
});

let attempts = 0;
test('passes on its retry', { ...scenario(), retry: 1 }, () => {
  attempts += 1;
  When`attempt ${attempts}`;
  expect(attempts).toBe(2);
});

describe('rows', () => {
  // Counts toward no case's position.
  test('a plain test beside the rows', () => undefined);

  // The second row's keys come in another order, which the first row's order sets for both.
  const payments = [named('a-euro-short', { euros: 1, served: false }), { served: true, euros: 2 }];
  test.for(payments)(
    'Paying $euros',
    { ...scenario({ rows: payments }), timeout: 5_000 },
    ({ euros }) => {
      When`I pay ${euros} €`;
    },
  );
});
