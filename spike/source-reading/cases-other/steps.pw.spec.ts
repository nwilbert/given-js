import { test } from '@playwright/test';
import { probe, scenarioProbe } from '../probe.ts';

interface Order {
  total: number;
  lines: readonly string[];
}

type Money = number;

test.describe('source reading (Playwright)', () => {
  test.beforeEach(() => {
    probe`pw beforeEach step`;
  });

  test('simple', scenarioProbe('pw simple'), () => {
    const euros: Money = 2;
    probe`pw simple pays ${euros} €`;
  });

  test('types on the same line', () => {
    const order = { total: 3, lines: [] } as Order satisfies Order; const map: Map<string, Array<number>> = new Map<string, Array<number>>(); probe`pw same line ${order.total} ${map.size}`;
  });

  interface Unused<T extends object = Record<string, unknown>> {
    value: T;
  }

  test('multi-line template after removed lines', async () => {
    const guest: string = 'Ann';
    const unused: Unused | undefined = undefined;
    await Promise.resolve(unused);
    probe`pw multi
      line ${guest}
      and ${guest.length > 2 ? 'long' : 'short'}`;
  });

  test('non-ascii before it on the same line', () => {
    const s = '€€€ 😀😀 日本語'; probe`pw after emoji ${s}`;
  });

  test('chained', () => {
    probe`pw chain when`.Then`pw chain then`;
  });

  for (const euros of [1, 2]) {
    test(`paying ${String(euros)}`, () => {
      probe`pw loop ${euros}`;
    });
  }
});
