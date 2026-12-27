// pytest-given's coffee shop example, ported to Vitest. Removing Given.js from this file deletes
// the import, the step lines, the attach lines and the scenario(…) arguments, and unwraps
// named(…).
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { attach, Given, named, scenario, Then, When } from '@given-js/vitest';

const TANK_ML = 1000;

interface Machine {
  coffees: number;
  price: number;
  waterMl: number;
  credit?: number;
  takeaway?: boolean;
}

let machine: Machine;

beforeEach(() => {
  Given`a coffee machine with 10 coffees`;
  machine = { coffees: 10, price: 2, waterMl: TANK_ML };
});

/** The machine under test: one coffee, drawing the cup's water from the tank. */
function brew(m: Machine, cupSize: number): void {
  if (cupSize > m.waterMl) throw new Error(`not enough water for a ${String(cupSize)} ml cup`);
  m.waterMl -= cupSize;
  m.coffees -= 1;
}

interface Db {
  open: boolean;
  queries: string[];
}

const dbTest = test.extend<{ db: Db }>({
  // eslint-disable-next-line no-empty-pattern -- Vitest reads a fixture's dependencies from its first parameter
  db: async ({}, use) => {
    Given`a database connection`;
    const conn: Db = { open: true, queries: [] };
    await use(conn);
    conn.open = false;
  },
});

test('Buying a coffee takes one from the machine', scenario({ tags: ['checkout'] }), () => {
  When`I buy a coffee`;
  machine.coffees -= 1;
  Then`the machine has 9 coffees left`;
  expect(machine.coffees).toBe(9);
  attach('Machine state', machine);
});

test('Plain text attachment', scenario(), () => {
  Given`a printed receipt`;
  const receipt = 'Coffee x1     $2.00\n----------------\nTotal:        $2.00';
  attach('Receipt', receipt);
  When`the total line is read back`;
  const totalLine = receipt.split('\n').at(-1);
  Then`it shows the $2.00 total`;
  expect(totalLine).toBe('Total:        $2.00');
});

dbTest('Test fixture with setup and *teardown* (`test.extend`)', scenario(), ({ db }) => {
  When`I run a query`;
  db.queries.push('SELECT 1');
  Then`the connection is **open** and the query was logged`;
  expect(db.open).toBe(true);
  expect(db.queries).toEqual(['SELECT 1']);
});

// A beforeAll hook runs once, and its given step leads every scenario of its block, before the
// file's beforeEach step.
describe('Shared setup (`beforeAll`)', () => {
  let queue: string[];

  beforeAll(() => {
    Given`a queue of three customers`;
    queue = ['Ann', 'Ben', 'Cy'];
  });

  test('The first customer in the queue is served first', scenario(), () => {
    When`the barista serves the next customer`;
    const served = queue[0];
    Then`Ann gets the first coffee`;
    expect(served).toBe('Ann');
  });

  test('Every customer in the queue gets a coffee', scenario(), () => {
    When`the barista serves the whole queue`;
    queue.forEach(() => {
      brew(machine, 200);
    });
    Then`the machine has 7 coffees left`;
    expect(machine.coffees).toBe(7);
  });
});

const payments = [
  named('a-euro-short', { euros: 1, allowed: false }),
  { euros: 2, allowed: true },
  { euros: 3, allowed: true },
];
test.for(payments)(
  'Parametrized test (renders as a parameter table)',
  scenario({ rows: payments, tags: ['pricing'] }),
  ({ euros, allowed }) => {
    When`I insert $${euros}`;
    const purchaseAllowed = euros >= machine.price;
    Then`the purchase ${allowed ? 'is allowed' : 'is refused'}`;
    expect(purchaseAllowed).toBe(allowed);
  },
);

const orders = [{ cupSize: 200 }, { cupSize: 350 }];
test.for(orders)('Row value surfaced as a given', scenario({ rows: orders }), ({ cupSize }) => {
  Given`an order for a ${cupSize} ml cup`;
  When`I brew the cup`;
  machine.coffees -= 1;
  Then`the machine has one fewer coffee`;
  expect(machine.coffees).toBe(9);
});

test('Template with a value that is not a row key (neutral highlight)', scenario(), () => {
  Given`I have some coins in hand`;
  const amount = 5;
  When`I insert $${amount}`;
  machine.credit = amount;
  machine.coffees -= 1;
  Then`the machine has ${machine.coffees} coffees left`;
  expect(machine.coffees).toBe(9);
});

const brews = [{ cupSize: 200 }, { cupSize: 300 }];
test.for(brews)(
  'Brew $cupSize ml (templated scenario title)',
  scenario({ rows: brews }),
  ({ cupSize }) => {
    When`I brew a ${cupSize} ml cup`;
    brew(machine, cupSize);
    Then`the tank is down ${cupSize} ml and the machine has one fewer coffee`;
    expect(machine.waterMl).toBe(TANK_ML - cupSize);
    expect(machine.coffees).toBe(9);
  },
);

const servings = [{ cupSize: 200 }, { cupSize: 400 }];
test.for(servings)(
  'Serve a $cupSize ml cup (one scenario per case)',
  scenario({ rows: servings, groupCases: false }),
  ({ cupSize }) => {
    // The large cup needs a step the small one doesn't, so the cases share no tree to merge.
    if (cupSize > 300) {
      Given`the barista reaches for a takeaway cup`;
      machine.takeaway = true;
    }
    When`I order a ${cupSize} ml cup`;
    brew(machine, cupSize);
    Then`the tank is down ${cupSize} ml and the machine has one fewer coffee`;
    expect(machine.waterMl).toBe(TANK_ML - cupSize);
    expect(machine.coffees).toBe(9);
  },
);

const flavors = [{ flavor: 'vanilla' }, { flavor: 'mocha' }];
test.for(flavors)(
  'Brew a $flavor coffee (per-case columns)',
  scenario({ rows: flavors, tags: ['pricing'] }),
  ({ flavor }) => {
    Given`the machine is primed for ${flavor}`;
    attach(
      'brew log',
      [
        `00:00  purge ${flavor} line, 40 ml at 92.8C`,
        `00:04  dose 18.5 g, grind 12, hopper: ${flavor}`,
        '00:09  pre-infuse at 3.0 bar for 4.0 s',
        '00:13  ramp to 9.0 bar',
        '00:27  stop at 36.0 g yield, ratio 1:1.95',
        `00:31  purge group head, ${flavor} residue cleared`,
      ].join('\n'),
    );
    When`I brew a ${flavor} coffee`;
    const price = machine.price + (flavor === 'mocha' ? 1 : 0);
    machine.coffees -= 1;
    Then`the drink costs ${price} euros`;
    expect(price).toBeGreaterThanOrEqual(machine.price);
  },
);

// A function that narrates holds its step lines itself, and its caller writes none for the call.
function insertCoins(m: Machine, amount: number): boolean {
  When`I insert $${amount}`;
  const accepted = amount >= m.price;
  if (accepted) m.coffees -= 1;
  return accepted;
}

function expectConsistent(m: Machine): void {
  Then`the machine state is consistent`;
  expect(m.price).toBe(2);
  attach('Final state', m);
}

test(
  'Helper functions can record their own steps',
  scenario({ tags: ['checkout', 'validation', 'ticket/CS-42'] }),
  () => {
    const accepted = insertCoins(machine, 2);
    Then`the coins are accepted`;
    expect(accepted).toBe(true);
    Then`a coffee is dispensed`;
    expect(machine.coffees).toBe(9);
    expectConsistent(machine);
  },
);

interface Loyalty {
  points: number;
}

function applyLoyaltyDiscount(loyalty: Loyalty, orderCount: number): void {
  When`the loyalty card is validated`;
  if (loyalty.points <= 0) throw new Error('no loyalty points');
  When`the discount is calculated`;
  loyalty.points -= Math.min(loyalty.points, orderCount);
}

function placeLargeOrder(loyalty: Loyalty, orderCount: number): void {
  When`I order ${orderCount} coffees`;
  machine.coffees -= orderCount;
  applyLoyaltyDiscount(loyalty, orderCount);
}

function expectPointsDeducted(loyalty: Loyalty): void {
  Then`the loyalty points are deducted`;
  expect(loyalty.points).toBe(2);
  attach('Loyalty state', loyalty);
}

test(
  'Helpers that call helpers record one list of steps',
  scenario({ tags: ['checkout', 'loyalty', 'discounts', 'ticket/CS-7'] }),
  () => {
    Given`a loyalty card with 5 points`;
    const loyalty: Loyalty = { points: 5 };
    placeLargeOrder(loyalty, 3);
    Then`the machine has 7 coffees left`;
    expect(machine.coffees).toBe(7);
    expectPointsDeducted(loyalty);
    expectConsistent(machine);
  },
);

function buyCoffee(m: Machine): void {
  if (m.coffees <= 0) throw new Error('the machine is sold out');
  m.coffees -= 1;
}

test(
  'An expected error, narrated as when + then',
  scenario({ tags: ['checkout', 'validation', 'ticket/CS-42'] }),
  () => {
    Given`a machine that has sold its last coffee`;
    machine.coffees = 0;
    When`a customer tries to buy a coffee`;
    Then`the machine reports it is sold out`;
    expect(() => {
      buyCoffee(machine);
    }).toThrow('sold out');
  },
);

test(
  'Many tags (the report collapses them behind a +N pill)',
  scenario({ tags: ['checkout', 'loyalty', 'discounts', 'pricing', 'inventory'] }),
  () => {
    Given`a loyalty card good for a $1 discount`;
    const discount = 1;
    When`I buy a coffee with the discount`;
    const pricePaid = machine.price - discount;
    machine.coffees -= 1;
    Then`I pay $1`;
    expect(pricePaid).toBe(1);
    Then`a coffee is dispensed`;
    expect(machine.coffees).toBe(9);
  },
);

test('Failure rendering (intentionally failing)', scenario(), () => {
  Then`the machine has 20 coffees`;
  expect(machine.coffees).toBe(20);
});

test('Skipped scenario rendering', scenario(), ({ skip }) => {
  skip('demonstrates skipped status');
  Then`this step never runs`;
});

function payWithLoyaltyCard(card: { stamps: number }): number {
  throw new Error(`the machine does not read loyalty cards yet (${String(card.stamps)} stamps)`);
}

test.fails(
  'Loyalty card earns a free coffee (planned feature)',
  scenario({ tags: ['loyalty'] }),
  () => {
    Given`a loyalty card with nine stamps`;
    const card = { stamps: 9 };
    When`I buy a coffee with the card`;
    const pricePaid = payWithLoyaltyCard(card);
    Then`the coffee is free`;
    expect(pricePaid).toBe(0);
  },
);

const skipped = [{ n: 1 }, { n: 2 }];
test.for(skipped)('All cases skipped', scenario({ rows: skipped }), ({ n }, { skip }) => {
  skip('awaiting fixture');
  Then`this case never runs`;
  expect(machine.coffees).toBe(n);
});
