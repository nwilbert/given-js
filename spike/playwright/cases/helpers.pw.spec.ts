import { expect } from '@playwright/test';
import { test } from '../fixtures.ts';
import { Given, Then, When } from '../recorder.ts';

const coins: number[] = [];
const insertCoins = When.helper('I insert {amount} coins', (amount: number) => {
  coins.push(amount);
});
const pressButton = When.helper('I press {button}', async (button: string) => {
  await new Promise((r) => setTimeout(r, 5));
  When`the machine reacts to ${button}`;
});
const buyCoffee = When.helper('I buy a coffee', async () => {
  await insertCoins(2);
  await pressButton('coffee');
});
const pay = When.helper('I pay {amount}', async (amount: number) => {
  await new Promise((r) => setTimeout(r, amount));
});
const failing = When.helper('I jam the slot', () => {
  throw new Error('slot jammed');
});
const checkSoft = Then.helper('the display shows {text}', (text: string) => {
  expect.soft(text).toBe('READY');
});
const otherPhase = Then.helper('it shows {text}', (text: string) => text);
const deep = When.helper('level {n}', async (n: number): Promise<void> => {
  if (n > 0) await deep(n - 1);
});

const concurrentMismatch = process.env.SPIKE_CONTEXT === 'als' ? [] : [{ type: 'expect-tree-mismatch' }];

test.describe('helpers under test.step', () => {
  test.beforeEach(async ({}, info) => {
    if (!info.title.includes('beforeEach')) return;
    Given`a hook's step`;
    await insertCoins(3);
  });

  test('a helper nests inside the step line open before it', async () => {
    When`I start`;
    await insertCoins(1);
    Then`the machine holds ${coins.length} coins`;
  });

  test('helpers nest in helpers', async () => {
    Given`a machine`;
    await buyCoffee();
    Then`a coffee comes out`;
  });

  test('a recursive helper nests three deep', async () => {
    When`I recurse`;
    await deep(3);
  });

  test('a helper of another phase follows as a sibling', async () => {
    When`I look`;
    await otherPhase('READY');
  });

  test('a sync helper still returns a promise', async () => {
    const r = insertCoins(1);
    expect(r).toBeInstanceOf(Promise);
    await r;
  });

  test('two helpers in Promise.all', { annotation: concurrentMismatch }, async () => {
    When`I pay twice`;
    await Promise.all([pay(20), pay(5)]);
  });

  test('a failing helper', { annotation: { type: 'fails-on-purpose' } }, async () => {
    When`I try`;
    await failing();
  });

  test('a soft failure inside a helper', async () => {
    Then`I check`;
    await checkSoft('BUSY');
    Then`I check again`;
    expect.soft(1).toBe(2);
  });

  test('retried, failing on the first attempt', async () => {
    When`attempt ${test.info().retry}`;
    await insertCoins(test.info().retry);
    expect(test.info().retry).toBeGreaterThan(0);
  });

  test('test.fail with a failing helper', async () => {
    test.fail();
    When`I break it`;
    await failing();
  });

  test('a helper called in beforeEach', async () => {
    await pay(1);
  });

  test('a worker-scoped fixture step', async ({ workerThing }) => {
    When`I use ${workerThing}`;
  });

  test.fixme('fixme', async () => {
    When`never`;
  });
});
