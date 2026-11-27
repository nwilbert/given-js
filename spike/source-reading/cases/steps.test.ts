import { beforeEach, describe, expect, test } from 'vitest';
import { probe, scenarioProbe } from '../probe.ts';
import { insert } from './helper.ts';

interface Order {
  total: number;
  lines: readonly string[];
}

type Money = number;

describe('source reading (ts)', () => {
  beforeEach(() => {
    probe`ts beforeEach step`;
  });

  test('simple', scenarioProbe('ts simple'), () => {
    const euros: Money = 2;
    probe`ts simple pays ${euros} €`;
    expect(euros).toBe(2);
  });

  test('types on the same line', () => {
    const order = { total: 3, lines: [] } as Order satisfies Order; const map: Map<string, Array<number>> = new Map<string, Array<number>>(); probe`ts same line ${order.total} ${map.size}`;
  });

  interface Unused<T extends object = Record<string, unknown>> {
    value: T;
    other?: Array<Map<string, Set<number>>>;
  }

  test('multi-line template after removed lines', async () => {
    const guest: string = 'Ann';
    const unused: Unused | undefined = undefined;
    await Promise.resolve(unused);
    probe`ts multi
      line ${guest}
      and ${guest.length > 2 ? 'long' : 'short'}`;
  });

  test('non-ascii before it on the same line', () => {
    const s = '€€€ 😀😀 日本語'; probe`ts after emoji ${s}`;
  });

  test('duplicate text', () => {
    const a = 'a';
    probe`ts dup ${a}`;
    const b = 'b';
    probe`ts dup ${b}`;
  });

  test('chained', () => {
    probe`ts chain when`.Then`ts chain then`;
  });

  test('helper in another module', () => {
    insert({ amount: 3 });
  });

  test('in a loop', () => {
    for (const n of [1, 2, 3]) probe`ts loop ${n}`;
  });

  test.for([
    { euros: 1, served: false },
    { euros: 2, served: true },
  ])('paying $euros', scenarioProbe('ts for'), ({ euros, served }) => {
    probe`ts for ${euros} ${served ? 'is served' : 'is refused'}`;
  });

  test(`template title`, scenarioProbe('ts template title'), () => {
    probe`ts template title step`;
  });
});
