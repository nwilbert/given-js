import { beforeEach, describe, test } from 'node:test';
import { probe, scenarioProbe } from '../probe.ts';

interface Order {
  total: number;
  lines: readonly string[];
}

type Money = number;

describe('source reading (node:test)', () => {
  beforeEach(() => {
    probe`nt beforeEach step`;
  });

  test('simple', scenarioProbe('nt simple'), () => {
    const euros: Money = 2;
    probe`nt simple pays ${euros} €`;
  });

  test('types on the same line', () => {
    const order = { total: 3, lines: [] } as Order satisfies Order; const map: Map<string, Array<number>> = new Map<string, Array<number>>(); probe`nt same line ${order.total} ${map.size}`;
  });

  test('multi-line template', async () => {
    const guest: string = 'Ann';
    await Promise.resolve();
    probe`nt multi
      line ${guest}
      and ${guest.length > 2 ? 'long' : 'short'}`;
  });

  test('non-ascii before it on the same line', () => {
    const s = '€€€ 😀😀 日本語'; probe`nt after emoji ${s}`;
  });

  test('chained', () => {
    probe`nt chain when`.Then`nt chain then`;
  });
});
