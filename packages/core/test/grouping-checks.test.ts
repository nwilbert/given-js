import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import { GroupingError } from '../src/grouping/errors.ts';
import { buildReport } from '../src/report/build.ts';
import { cases, context, substitution, literal, plain, step } from './grouping-support.ts';

function refusal(results: Parameters<typeof buildReport>[0]): string {
  try {
    buildReport(results, context);
  } catch (error) {
    expect(error).toBeInstanceOf(GroupingError);
    return (error as Error).message;
  }
  throw new Error('grouping accepted the cases');
}

const id = "'coffee.test.ts > Pricing $flavor'";
const at = ' (coffee.test.ts:3)';

function pricing(
  build: (flavor: string, i: number) => Parameters<typeof step>[1] | ReturnType<typeof plain>,
) {
  return cases(
    'Pricing $flavor',
    ['vanilla', 'mocha'].map((flavor, i) => {
      const built = build(flavor, i);
      return { cells: { flavor }, steps: [Array.isArray(built) ? step('when', built) : built] };
    }),
  );
}

describe('the rejected forms', () => {
  test('rule 1: a plain-string step whose text varies', () => {
    expect(refusal(pricing((flavor) => plain('when', `I brew ${flavor}`)))).toBe(
      `step narration in ${id} varies across cases but records no substitutions — a plain string bakes case [vanilla]'s values. Use a tagged template: When\`…\`, or scenario({ groupCases: false }) to report one scenario per case.${at}`,
    );
  });

  test.for(['derived:', 'attachment:'])('a row key that starts with %s', (prefix) => {
    const key = `${prefix}0`;
    const results = cases('Pricing', [{ cells: { [key]: 'a' } }, { cells: { [key]: 'b' } }]);
    expect(refusal(results)).toBe(
      `the row key '${key}' in 'coffee.test.ts > Pricing' starts with '${prefix}', which the parameter table keeps for the columns it generates. Rename the row key, or use scenario({ groupCases: false }) to report one scenario per case.${at}`,
    );
  });

  test.for([
    ['another term', { name: 'VIP', display: 'guest' }],
    ['another form', { name: 'Guest', display: 'guests' }],
  ] as const)('a title whose term ref is %s in another case', ([, other]) => {
    const results = cases('Pricing', [{ cells: { a: '1' } }, { cells: { a: '2' } }]);
    const titled = results.map((result, i) => {
      const term = i === 0 ? { name: 'Guest', display: 'guest' } : other;
      return {
        ...result,
        meta: { ...result.meta, title: [{ substitution: '${row.who}', term }] },
      };
    });
    expect(refusal(titled)).toBe(
      `the term ref \${row.who} in the title of 'coffee.test.ts > guest' varies across cases — a term ref must name the same term and read the same in every case. Give the row a key for it and name that, or use scenario({ groupCases: false }) to report one scenario per case.${at}`,
    );
  });

  test('A substitution that varies across cases must be a bare name', scenario(), () => {
    Given`a ${gj.substitution} whose ${gj.sourceText}, \`order.total\`, varies across the ${gj.case.s}`;
    const results = pricing((_f, i) => [
      literal('it costs '),
      substitution(String(2 + i), 'order.total'),
    ]);
    When`the ${gj.case.s} ${gj.group}`;
    Then`the run fails, saying to bind it to a local and narrate that`;
    expect(refusal(results)).toBe(
      `'order.total' in ${id} varies across cases — bind it to a local and narrate that: const value = order.total; When\`… \${value} …\`.${at}`,
    );
  });

  test('an unread varying substitution names its call site', () => {
    const results = pricing((_f, i) => [
      literal('it costs '),
      substitution(String(2 + i), null),
    ]).map((r) => ({
      ...r,
      recorded: r.recorded && {
        ...r.recorded,
        unread: ['no tagged template at coffee.test.ts:9:5'],
      },
    }));
    expect(refusal(results)).toBe(
      `a substitution in ${id} varies across cases, but its source could not be read (no tagged template at coffee.test.ts:9:5), so nothing names its column. Use scenario({ groupCases: false }) to report one scenario per case.${at}`,
    );
  });

  test('rule 3: a substitution naming a row key that narrates another value', () => {
    const results = cases(
      'Paying $euros',
      ['1', '2'].map((euros) => ({
        cells: { euros },
        steps: [
          step('when', [
            literal('I pay '),
            substitution(String(Number(euros) * 2), 'euros', { rowRendered: euros }),
          ]),
        ],
      })),
    );
    expect(refusal(results)).toBe(
      `'euros' in 'coffee.test.ts > Paying $euros' matches a row key but narrates a value that row does not hold (case [1] narrates '2') — the cell and the step would disagree. Either a local rebinds the row key, in which case rename the local; or the body changes the value before narrating it, in which case bind the result to its own name and narrate that.${at}`,
    );
  });

  test('rule 5: an attachment label in some cases only', () => {
    const results = cases(
      'Pricing $flavor',
      ['vanilla', 'mocha'].map((flavor) => ({
        cells: { flavor },
        steps: [
          step('given', [literal('primed')], {
            attachments: [{ label: `${flavor} log`, content: 'x', contentType: 'text' }],
          }),
        ],
      })),
    );
    expect(refusal(results)).toBe(
      `attachment label 'mocha log' in ${id} is attached in case [mocha] but not case [vanilla] (or the other way round) — a label names the payload and must read the same in every case. Use a constant label and let the content vary: attach('<constant>', …).${at}`,
    );
  });

  test.for([
    ['another phase', [plain('given', 'a cup'), plain('when', 'I brew')]],
    [
      'a further step',
      [plain('when', 'I brew'), plain('then', 'it is hot'), plain('then', 'it steams')],
    ],
    ['a step less', [plain('when', 'I brew')]],
  ] as const)('rule 6: a different step structure, with %s', ([, steps]) => {
    const results = cases('Pricing $flavor', [
      {
        cells: { flavor: 'vanilla' },
        steps: [plain('when', 'I brew'), plain('then', 'it is hot')],
      },
      { cells: { flavor: 'mocha' }, steps: [...steps] },
    ]);
    expect(refusal(results)).toBe(
      `case [mocha] of ${id} narrates a different step structure than case [vanilla] — a grouped scenario renders one tree for every row, so the cases cannot be merged honestly. Use scenario({ groupCases: false }) to report one scenario per case.${at}`,
    );
  });

  test('rule 6: different wording or a different expression', () => {
    expect(
      refusal(
        pricing((flavor, i) => [
          literal(i ? 'I owe ' : 'I pay '),
          substitution(flavor, 'flavor', { rowRendered: flavor }),
        ]),
      ),
    ).toContain(
      "narrates different wording ('I pay ' vs 'I owe ') in its when step than case [vanilla]",
    );
    expect(
      refusal(
        pricing((flavor, i) => [
          literal('I pay '),
          substitution(flavor, i ? 'other' : 'flavor', { rowRendered: flavor }),
        ]),
      ),
    ).toContain("narrates a different expression ('flavor' vs 'other') in its when step");
  });

  test('rule 6: a differently shaped narration, or a different formatting', () => {
    const paid = (flavor: string) => [
      literal('I pay '),
      substitution(flavor, 'flavor', { rowRendered: flavor }),
    ];
    expect(
      refusal(pricing((flavor, i) => (i ? [...paid(flavor), literal(' now')] : paid(flavor)))),
    ).toContain('narrates a differently shaped narration in its when step');
    expect(
      refusal(
        pricing((flavor, i) => [
          literal('I pay '),
          substitution(flavor, 'flavor', { rowRendered: flavor, literal: i === 1 }),
        ]),
      ),
    ).toContain("narrates a different formatting of 'flavor' in its when step");
  });

  test('rule 4: a term ref whose reading varies across cases', () => {
    const results = cases(
      'Greeting $name',
      ['Alice', 'Bob'].map((name) => ({
        cells: { name },
        steps: [
          step('given', [
            { kind: 'term', name: 'Guest', display: name, expression: 'Pg.Guest(name)' },
            literal(' arrives'),
          ]),
        ],
      })),
    );
    expect(refusal(results)).toBe(
      `the term ref Pg.Guest(name) in 'coffee.test.ts > Greeting $name' varies across cases — a term ref must name the same term and read the same in every case. Split the term ref from the value: Given\`\${Pg.Guest} \${name} …\`, or use scenario({ groupCases: false }) to report one scenario per case.${at}`,
    );
  });

  test('rule 4 without a handle called with the value names stand-ins for both', () => {
    const results = cases(
      'Greeting $name',
      ['Alice', 'Bob'].map((name) => ({
        cells: { name },
        steps: [
          step('given', [
            { kind: 'term', name, display: name, expression: 'guest' },
            literal(' arrives'),
          ]),
        ],
      })),
    );
    expect(refusal(results)).toContain(
      'Split the term ref from the value: Given`${Term} ${value} …`',
    );
  });

  test('none fires when the text is constant across cases', () => {
    const results = pricing(() => [literal('it costs '), substitution('2', 'order.total')]);
    expect(() => buildReport(results, context)).not.toThrow();
  });
});
