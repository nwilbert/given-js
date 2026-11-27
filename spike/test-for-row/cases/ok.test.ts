import { describe, expect, it, test } from 'vitest';
import { cases, scenario } from '../adapter.ts';

const row = (): unknown => globalThis.__spikeCase?.row;
const shared = [{ n: 1 }, { n: 2 }];

describe('cases(…) where it belongs', () => {
  test.for(
    cases([
      { euros: 1, served: false },
      { euros: 2, served: true },
      { euros: 3, served: true },
    ]),
  )('paying $euros', scenario(), (r) => {
    expect(row()).toBe(r);
  });

  it.for(cases([{ n: 1 }, { n: 2 }]))('it.for $n', scenario(), (r) => {
    expect(row()).toBe(r);
  });

  test.each(cases([{ n: 1 }, { n: 2 }]))('each $n', scenario(), (r) => {
    expect(row()).toBe(r);
  });

  test.for(cases(shared))('rows from a variable $n', scenario(), (r) => {
    expect(row()).toBe(r);
  });

  test.for(cases([{ n: 1 }, { n: 1 }]))('equal rows $n', scenario(), (r) => {
    expect(row()).toBe(r);
  });

  test.for(cases([{ n: 1 }, { n: 2 }]))('spread options $n', { ...scenario(), timeout: 10_000 }, (r) => {
    expect(row()).toBe(r);
  });

  test.skip.for(cases([{ n: 1 }]))('skip.for $n', scenario(), () => {});

  test.concurrent.for(cases([{ n: 1 }, { n: 2 }]))('concurrent.for $n', scenario(), () => {});

  const withFixture = test.extend({
    machine: async ({}, use) => {
      await use('m');
    },
  });
  withFixture.for(cases([{ n: 1 }, { n: 2 }]))('extend.for $n', scenario(), (r, { machine }) => {
    expect(machine).toBe('m');
    expect(row()).toBe(r);
  });

  test.for(cases([{ n: 1 }]))('a single row $n', scenario(), (r) => {
    expect(row()).toBe(r);
  });

  test('a plain scenario', scenario(), () => {
    expect(globalThis.__spikeCase).toEqual({ index: 0, row: undefined });
  });

  describe('nested', () => {
    test.for(cases([{ n: 1 }, { n: 2 }]))('nested $n', scenario(), (r) => {
      expect(row()).toBe(r);
    });
  });
});
