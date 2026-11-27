import { beforeEach, describe, expect, test } from 'vitest';
import { probe, scenarioProbe } from '../probe.ts';

describe('source reading (js)', () => {
  beforeEach(() => {
    probe`js beforeEach step`;
  });

  test('simple', scenarioProbe('js simple'), () => {
    const euros = 2;
    probe`js simple pays ${euros} €`;
    expect(euros).toBe(2);
  });

  test('multi-line template', async () => {
    const guest = 'Ann';
    await Promise.resolve();
    probe`js multi
      line ${guest}
      and ${guest.length > 2 ? 'long' : 'short'}`;
  });

  test('non-ascii before it on the same line', () => {
    const s = '€€€ 😀😀 日本語'; probe`js after emoji ${s}`;
  });

  test('chained', () => {
    probe`js chain when`.Then`js chain then`;
  });

  test.for([{ euros: 1 }, { euros: 2 }])('paying $euros', scenarioProbe('js for'), ({ euros }) => {
    probe`js for ${euros}`;
  });
});
