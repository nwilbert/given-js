import { describe, expect, test, vi } from 'vitest';
import { cases, named, scenario } from '../src/index.ts';
import { moduleErrors, runFixtures } from './run-fixtures.ts';

// This file starts Vitest runs of its own, which a slow CI runner can keep past the default limits:
// 5 seconds for a test, 10 for a hook.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

describe('scenario', () => {
  test('Buying a coffee', scenario({ tags: ['checkout'] }), ({ task }) => {
    expect(task.meta.given).toMatchObject({
      tags: ['checkout'],
      groupCases: true,
      title: [{ literal: 'Buying a coffee' }],
    });
    expect(task.meta.given?.site?.file.replaceAll('\\', '/')).toMatch(/scenario\.test\.ts$/);
  });

  test.for(cases([named('a-euro-short', { euros: 1, served: false }), { euros: 2, served: true }]))(
    'Paying $euros',
    scenario({ groupCases: false }),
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

describe('misused cases(…)', () => {
  test('a test.for without cases(…) fails its file', async () => {
    const modules = await runFixtures('cases', ['forgot.test.ts']);
    expect(moduleErrors(modules, 'forgot.test.ts').join('\n')).toContain(
      "forgot.test.ts:4: wrap the rows of this test.for(…) in cases(…), so Given.js knows each case's row.",
    );
  });

  test('rows handed to a test.for through a variable fail its file, saying where cases(…) goes', async () => {
    const modules = await runFixtures('cases', ['variable.test.ts']);
    const errors = moduleErrors(modules, 'variable.test.ts').join('\n');
    expect(errors).toContain(
      'variable.test.ts:4: write cases(…) inside the parentheses of the test.for(…) at ',
    );
    expect(errors).toContain(
      'variable.test.ts:5, as test.for(cases([…])), so Given.js knows whose rows they are.',
    );
  });

  test('rows pending at a plain test fail its file', async () => {
    const modules = await runFixtures('cases', ['misplaced.test.ts']);
    expect(moduleErrors(modules, 'misplaced.test.ts').join('\n')).toContain(
      'cases(…) belongs inside the parentheses of the test.for(…) or test.each(…) whose scenario(…) takes its rows',
    );
  });
});
