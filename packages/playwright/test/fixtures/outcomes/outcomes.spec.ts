import { expect } from '@playwright/test';
import { attach, Given, scenario, test as base, Then, When } from '@given-js/playwright';

const test = base.extend<{ machine: { coffees: number }; broken: undefined }>({
  machine: async ({}, use) => {
    Given`a coffee machine`;
    await use({ coffees: 10 });
  },
  broken: async () => {
    throw new Error('no water');
  },
});

async function brew(count: number): Promise<number> {
  return await test.step(`brew ${count}`, () => {
    When`I brew ${count} coffees`;
    return count;
  });
}

test.describe('Coffee machine', () => {
  test.beforeEach(() => {
    Given`a clean cup`;
  });

  test('passes', scenario({ tags: ['checkout', '@slow'] }), async ({ machine }) => {
    const coffees = await brew(2);
    Then`I have ${coffees} coffees`;
    attach('Machine', machine);
    expect(coffees).toBe(2);
  });
});

test('not a scenario', () => {});

test('fails', scenario(), () => {
  When`I pay`;
  Then`I get a coffee`;
  expect(1).toBe(2);
});

test('fails with a cause', scenario(), () => {
  throw new TypeError('broken', { cause: new Error('worn out') });
});

test('times out', scenario(), async () => {
  test.setTimeout(300);
  When`I wait`;
  await new Promise(() => {});
});

test('a broken fixture', scenario(), ({ broken }) => {
  When`never reached ${broken}`;
});

test.describe('after', () => {
  test.afterEach(() => {
    throw new Error('left dirty');
  });
  test('a broken afterEach', scenario(), () => {
    When`I leave`;
  });
  test('a broken body and afterEach', scenario(), () => {
    throw new Error('body');
  });
});

test.describe('hung', () => {
  test.afterEach(() => new Promise(() => {}));
  test('a hung afterEach', scenario(), () => {
    When`I leave`;
  });
});

test.describe('beforeAll', () => {
  test.beforeAll(() => {
    throw new Error('no power');
  });
  test('a broken beforeAll', scenario(), () => {});
  test('never reached', scenario(), () => {});
});

test.fail('fails as expected', scenario(), () => {
  throw new Error('known');
});

test.fail('passes unexpectedly', scenario(), () => {});

test.skip('skipped', scenario(), () => {});

test('skipped in its body', scenario(), () => {
  When`I look`;
  test.skip(true, 'out of beans');
});

test.fixme('fixme', scenario(), () => {});
