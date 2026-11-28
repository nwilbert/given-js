// Spike 3: a Given step in a beforeAll hook leads every scenario of that hook's describe block.
import { afterAll, beforeAll, describe, test } from 'vitest';
import { Given } from '../recorder.ts';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function arrange(what: string): void {
  Given(what);
}

beforeAll(() => {
  Given('file');
});

test('at the top level', { meta: { expectShared: ['file'] } }, () => {});

describe('A', () => {
  test('declared before A’s beforeAll', { meta: { expectShared: ['file', 'A'] } }, () => {});

  beforeAll(async () => {
    await wait(5);
    Given('A');
  });

  describe('A1', () => {
    beforeAll(() => {
      arrange('A1 through a helper');
    });
    test('nested', { meta: { expectShared: ['file', 'A', 'A1 through a helper'] } }, () => {});
  });

  describe('A2 without a beforeAll', () => {
    test('nested', { meta: { expectShared: ['file', 'A'] } }, () => {});
  });

  test('after the nested blocks', { meta: { expectShared: ['file', 'A'] } }, () => {});
});

describe('B', () => {
  beforeAll(() => {
    Given('B1');
    Given('B2');
  });
  test('two shared steps', { meta: { expectShared: ['file', 'B1', 'B2'] } }, () => {});
});

const withFileFixture = test.extend<{ db: string }>({
  db: [
    async ({}, use) => {
      Given('a file-scoped fixture');
      await use('db');
    },
    { scope: 'file' },
  ],
});

describe('C file-scoped fixture', () => {
  withFileFixture('first user', { meta: { expectShared: ['file'] } }, ({ db }) => {
    void db;
  });
  withFileFixture('second user', { meta: { expectShared: ['file'] } }, ({ db }) => {
    void db;
  });
});

describe.concurrent('D concurrent blocks', () => {
  describe('D1', () => {
    beforeAll(async () => {
      await wait(30);
      Given('D1');
    });
    test('slow hook', { meta: { expectShared: ['file', 'D1'] } }, () => {});
  });
  describe('D2', () => {
    beforeAll(async () => {
      await wait(1);
      Given('D2');
    });
    test('fast hook', { meta: { expectShared: ['file', 'D2'] } }, () => {});
  });
});

describe('E sibling concurrent blocks', () => {
  describe.concurrent('E1', () => {
    beforeAll(async () => {
      await wait(30);
      Given('E1');
    });
    test('slow hook', { meta: { expectShared: ['file', 'E1'] } }, () => {});
  });
  describe.concurrent('E2', () => {
    beforeAll(async () => {
      await wait(1);
      Given('E2');
    });
    test('fast hook', { meta: { expectShared: ['file', 'E2'] } }, () => wait(100));
  });
});

describe('F a step in afterAll', () => {
  beforeAll(() => {
    Given('F');
  });
  afterAll(() => {
    Given('too late');
  });
  test('runs', { meta: { expectShared: ['file', 'F'] } }, () => {});
});
