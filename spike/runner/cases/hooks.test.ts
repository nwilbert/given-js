// Spike 2: tell an error from a hook or a fixture (status `error`) from one in the body (`failed`).
import { afterEach, aroundEach, beforeAll, beforeEach, describe, expect, onTestFinished, test } from 'vitest';
import { Given } from '../recorder.ts';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('beforeEach throws', () => {
  beforeEach(() => {
    Given('a hook that throws');
    throw new Error('from beforeEach');
  });
  test('body never runs', { meta: { expected: 'error' } }, () => {});
});

describe('beforeEach times out', () => {
  beforeEach(() => wait(500), 50);
  test('body never runs', { meta: { expected: 'error' } }, () => {});
});

describe('the body fails', () => {
  test('by throwing', { meta: { expected: 'failed' } }, () => {
    throw new Error('from the body');
  });
  test('by an assertion', { meta: { expected: 'failed' } }, () => {
    expect(1).toBe(2);
  });
  test('by a soft assertion only', { meta: { expected: 'failed' } }, () => {
    expect.soft(1).toBe(2);
  });
  test('by timing out', { meta: { expected: 'failed' }, timeout: 50 }, () => wait(500));
});

describe('afterEach throws', () => {
  afterEach(() => {
    throw new Error('from afterEach');
  });
  test('after a passing body', { meta: { expected: 'error' } }, () => {});
  test('after a failing body', { meta: { expected: 'failed' } }, () => {
    throw new Error('from the body');
  });
});

describe('a beforeEach cleanup throws', () => {
  beforeEach(() => () => {
    throw new Error('from the cleanup');
  });
  test('after a passing body', { meta: { expected: 'error' } }, () => {});
});

describe('onTestFinished throws', () => {
  test('after a passing body', { meta: { expected: 'error' } }, () => {
    onTestFinished(() => {
      throw new Error('from onTestFinished');
    });
  });
});

const withFixtures = test.extend<{ broken: number; tearsDown: number }>({
  broken: async ({}, use) => {
    Given('a fixture that throws');
    throw new Error('from fixture setup');
    await use(1);
  },
  tearsDown: async ({}, use) => {
    await use(1);
    throw new Error('from fixture teardown');
  },
});

const withAutoFixture = test.extend<{ brokenAuto: number }>({
  brokenAuto: [
    async ({}, _use) => {
      throw new Error('from auto fixture setup');
    },
    { auto: true },
  ],
});

describe('fixtures', () => {
  withAutoFixture('auto fixture setup throws', { meta: { expected: 'error' } }, () => {});
  withFixtures('setup throws', { meta: { expected: 'error' } }, ({ broken }) => {
    expect(broken).toBe(1);
  });
  withFixtures('teardown throws after a passing body', { meta: { expected: 'error' } }, ({ tearsDown }) => {
    expect(tearsDown).toBe(1);
  });
});

describe('aroundEach throws before the test', () => {
  aroundEach(async () => {
    throw new Error('from aroundEach');
  });
  test('body never runs', { meta: { expected: 'error' } }, () => {});
});

describe('retries', () => {
  let bodyRuns = 0;
  test('fails once, passes on retry', { meta: { expected: 'passed' }, retry: 1 }, () => {
    bodyRuns++;
    if (bodyRuns === 1) throw new Error('first attempt');
  });

  let hookRuns = 0;
  describe('hook fails first, body fails second', () => {
    beforeEach(() => {
      hookRuns++;
      if (hookRuns === 1) throw new Error('hook, first attempt');
    });
    test('last attempt counts', { meta: { expected: 'failed' }, retry: 1 }, () => {
      throw new Error('body, second attempt');
    });
  });
});

describe('beforeAll throws', () => {
  beforeAll(() => {
    throw new Error('from beforeAll');
  });
  test('never starts', { meta: { expected: 'error' } }, () => {});
});

describe('test.fails', () => {
  test.fails('body fails as expected', { meta: { expected: 'xfailed' } }, () => {
    throw new Error('expected');
  });
  describe('with a failing beforeEach', () => {
    beforeEach(() => {
      throw new Error('from beforeEach');
    });
    test.fails('hook error', { meta: { expected: 'error' } }, () => {});
  });
});
