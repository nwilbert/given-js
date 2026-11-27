import { describe, expect, it, test } from 'vitest';
import { cases, scenario } from '../adapter.ts';

const seen = (): unknown => globalThis.__spikeCase;

describe('plain test.for, rows unmarked', () => {
  test.for([
    { euros: 1, served: false },
    { euros: 2, served: true },
    { euros: 3, served: true },
  ])('paying $euros', scenario(), (row) => {
    expect(seen()).toMatchObject({ row });
    expect(globalThis.__spikeCase?.row).toBe(row);
  });
});

describe('rows marked with cases()', () => {
  test.for(cases([{ euros: 1 }, { euros: 2 }]))('marked $euros', scenario(), (row) => {
    expect(globalThis.__spikeCase?.row).toBe(row);
  });
});

describe('variants', () => {
  it.for([{ n: 1 }, { n: 2 }])('it.for $n', scenario(), (row) => {
    expect(globalThis.__spikeCase?.row).toBe(row);
  });

  test.skip.for([{ n: 1 }])('skip.for $n', scenario(), () => {});

  test.concurrent.for([{ n: 1 }, { n: 2 }])('concurrent.for $n', scenario(), (row, { expect }) => {
    expect(globalThis.__spikeCase?.row).toBe(row);
  });

  const withFixture = test.extend({ machine: async ({}, use) => { await use('m'); } });
  withFixture.for([{ n: 1 }, { n: 2 }])('extend.for $n', scenario(), (row, { machine }) => {
    expect(machine).toBe('m');
    expect(globalThis.__spikeCase?.row).toBe(row);
  });

  test.for([{ n: 1 }, { n: 1 }])('equal rows $n', scenario(), (row) => {
    expect(globalThis.__spikeCase?.row).toBe(row);
  });

  test.each([{ n: 1 }, { n: 2 }])('each $n', scenario(), (row) => {
    expect(globalThis.__spikeCase?.row).toBe(row);
  });

  test('a plain test in between', scenario(), () => {
    expect(globalThis.__spikeCase?.index).toBe(0);
  });
});
