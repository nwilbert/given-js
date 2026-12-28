import { describe, expect, test, vi } from 'vitest';
import type { TestOptions } from 'vitest';
import { named, scenario } from '../src/index.ts';
import { moduleErrors, runFixtures } from './run-fixtures.ts';

// This file starts Vitest runs of its own, which a slow CI runner can keep past the default limits:
// 5 seconds for a test, 10 for a hook.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

/** Stands in for the `test(…)` call that takes `options`, which `scenario(…)` looks for. */
function declared(options: TestOptions): TestOptions {
  return options;
}

describe('scenario', () => {
  test('Buying a coffee', scenario({ tags: ['checkout'] }), ({ task }) => {
    expect(task.meta.given).toMatchObject({
      tags: ['checkout'],
      groupCases: true,
      title: [{ literal: 'Buying a coffee' }],
    });
    expect(task.meta.given?.site?.file.replaceAll('\\', '/')).toMatch(/scenario\.test\.ts$/);
  });

  test('takes one tag as a string', () => {
    const { meta } = declared(scenario({ tags: 'checkout' }));
    expect(meta?.given?.tags).toEqual(['checkout']);
  });

  const payments = [named('a-euro-short', { euros: 1, served: false }), { euros: 2, served: true }];
  test.for(payments)(
    'Paying $euros',
    scenario({ rows: payments, groupCases: false }),
    (_row, { task }) => {
      expect(task.meta.given).toMatchObject({
        groupCases: false,
        // Vitest fills $euros itself, so the title has it as a substitution.
        title: [
          { literal: 'Paying ' },
          { substitution: '$euros', shape: { kind: 'name', text: 'euros' } },
        ],
      });
    },
  );
});

describe('misused rows', () => {
  test.for([
    [
      'a test.for over other rows',
      'other.test.ts',
      'other.test.ts:6: this test.for(…) runs over other rows than its scenario({ rows }) names.',
    ],
    [
      'rows on a plain test',
      'misplaced.test.ts',
      'misplaced.test.ts:4: scenario({ rows }) names the rows of a test.for(…) or test.each(…), and this test has none.',
    ],
  ] as const)('%s fails its file', async ([, file, message]) => {
    expect(moduleErrors(await runFixtures('rows', [file]), file).join('\n')).toContain(message);
  });
});
