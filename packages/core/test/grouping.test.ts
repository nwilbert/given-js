import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import type { TitlePiece } from '../src/capture.ts';
import { buildReport } from '../src/report/build.ts';
import type { ImageType, Scenario } from '../src/schema.ts';
import { validateReport } from '../../../test/validate.ts';
import {
  cases,
  type CaseSpec,
  context,
  substitution,
  literal,
  plain,
  root,
  step,
} from './grouping-support.ts';

const phrases = { true: 'is served', false: 'is refused' };

const log = (content: string, label = 'log') => ({
  label,
  content,
  contentType: 'text' as const,
});

function paying(euros: string, served: boolean) {
  return {
    cells: { euros, served },
    steps: [
      step('when', [
        literal('I pay '),
        substitution(euros, 'euros', { rowRendered: euros }),
        literal(' €'),
      ]),
      step('then', [
        literal('the coffee '),
        substitution(served ? phrases.true : phrases.false, 'served', {
          phrases,
          rowRendered: served ? phrases.true : phrases.false,
        }),
      ]),
    ],
  };
}

function grouped(results: Parameters<typeof buildReport>[0]): Scenario {
  const { report } = buildReport(results, context);
  expect(validateReport(report)).toEqual([]);
  expect(report.scenarios).toHaveLength(1);
  const scenario = report.scenarios[0];
  if (!scenario) throw new Error('no scenario');
  return scenario;
}

describe('grouping a test.for', () => {
  test('keeps two files apart whose workers both counted their scenario from 0', () => {
    const coffee = cases('Paying $euros', [paying('1', false), paying('2', true)], 'scenario-0');
    const tea = coffee.map((result) => ({ ...result, file: join(root, 'tea.test.ts') }));
    const { report, warnings } = buildReport([...coffee, ...tea], context);
    expect(warnings).toEqual([]);
    expect(report.scenarios.map((s) => [s.id, s.parameters?.cases.map((c) => c.id)])).toEqual([
      ['coffee.test.ts > Paying $euros', ['1, false', '2, true']],
      ['tea.test.ts > Paying $euros', ['1, false', '2, true']],
    ]);
  });

  test('keeps the case IDs of two files apart when their cases report one scenario each', () => {
    const coffee = cases('Paying $euros', [paying('1', false)], 'scenario-0').map((result) => ({
      ...result,
      meta: { ...result.meta, groupCases: false },
    }));
    const tea = coffee.map((result) => ({ ...result, file: join(root, 'tea.test.ts') }));
    const { report } = buildReport([...coffee, ...tea], context);
    expect(report.scenarios.map((s) => s.case_identity?.id)).toEqual(['1, false', '1, false']);
  });

  test(
    'The cases of a parameterized scenario group into one with a parameter table',
    scenario(),
    () => {
      Given`two ${gj.case.s} of a ${gj.parameterizedScenario} that pay 1 and 2 euros`;
      const results = cases('Paying $euros', [paying('1', false), paying('2', true)]);
      When`the ${gj.report} is built from them`;
      const scenario = grouped(results);
      Then`they ${gj.group} into one ${gj.scenario}, whose ${gj.titleToken} names a column`;
      expect(scenario.id).toBe('coffee.test.ts > Paying $euros');
      expect(scenario.case_identity).toBeNull();
      expect(scenario.narration).toEqual({
        text: 'Paying {euros}',
        parts: [
          { value: 'Paying ' },
          { name: 'euros', column_id: 'euros', literal: false, phrases: null },
        ],
      });
      Then`each step's varying ${gj.substitution} names its column`;
      expect(scenario.steps.map((s) => s.narration.text)).toEqual([
        'I pay {euros} €',
        'the coffee {is served / is refused}',
      ]);
      Then`the placeholder of served keeps both its ${gj.BooleanPhrase.s}`;
      expect(scenario.steps[1]?.narration.parts[1]).toEqual({
        name: 'served',
        column_id: 'served',
        literal: false,
        phrases,
      });
      Then`its ${gj.parameterTable} holds each ${gj.case} by its ${gj.caseID} and values`;
      expect(scenario.parameters?.columns).toEqual([
        { id: 'euros', name: 'euros', kind: 'param' },
        { id: 'served', name: 'served', kind: 'param' },
      ]);
      expect(scenario.parameters?.cases.map((c) => [c.id, c.values, c.status])).toEqual([
        ['1, false', ['1', false], 'passed'],
        ['2, true', ['2', true], 'passed'],
      ]);
      expect(scenario.parameters?.cases[0]?.node_id).toBe('coffee.test.ts > Paying 1 [1, false]');
      expect(scenario.slug).toBe('coffee/paying-euros');
      expect(scenario.duration_ms).toBe(20);
    },
  );

  test('promotes a varying local named in any script', () => {
    const scenario = grouped(
      cases(
        'Pricing $flavor',
        ['vanilla', 'mocha'].map((flavor, i) => ({
          cells: { flavor },
          steps: [step('then', [literal('size '), substitution(String(2 + i), 'größe')])],
        })),
      ),
    );
    expect(scenario.parameters?.columns.at(-1)?.name).toBe('größe');
  });

  test('promotes a varying local to a derived column', () => {
    const scenario = grouped(
      cases(
        'Pricing $flavor',
        ['vanilla', 'mocha'].map((flavor, i) => ({
          cells: { flavor },
          steps: [step('then', [literal('it costs '), substitution(String(2 + i), 'price')])],
        })),
      ),
    );
    expect(scenario.steps[0]?.narration.text).toBe('it costs {price}');
    expect(scenario.parameters?.columns.at(-1)).toEqual({
      id: 'derived:0',
      name: 'price',
      kind: 'derived',
    });
    expect(scenario.parameters?.cases.map((c) => c.values)).toEqual([
      ['vanilla', '2'],
      ['mocha', '3'],
    ]);
  });

  test('keeps a value inline that every case renders the same', () => {
    const scenario = grouped(
      cases(
        'Pricing $flavor',
        ['vanilla', 'mocha'].map((flavor) => ({
          cells: { flavor },
          steps: [step('then', [literal('it costs '), substitution('2', 'price')])],
        })),
      ),
    );
    expect(scenario.steps[0]?.narration).toEqual({
      text: 'it costs 2',
      parts: [{ value: 'it costs ' }, { rendered: '2' }],
    });
  });

  test('two derived columns with one name get distinct names', () => {
    const scenario = grouped(
      cases(
        'Pricing $flavor',
        ['vanilla', 'mocha'].map((flavor, i) => ({
          cells: { flavor },
          steps: [
            step('when', [literal('I pay '), substitution(String(1 + i), 'price')]),
            step('then', [literal('it costs '), substitution(String(5 + i), 'price')]),
          ],
        })),
      ),
    );
    expect(scenario.parameters?.columns.map((c) => [c.id, c.name])).toEqual([
      ['flavor', 'flavor'],
      ['derived:0', 'price'],
      ['derived:1', 'price #2'],
    ]);
    expect(scenario.steps.map((s) => s.narration.text)).toEqual([
      'I pay {price}',
      'it costs {price #2}',
    ]);
  });

  test('promotes a varying attachment to a column and keeps an identical one inline', () => {
    const scenario = grouped(
      cases(
        'Brewing $flavor',
        ['vanilla', 'mocha'].map((flavor) => ({
          cells: { flavor },
          steps: [
            step(
              'given',
              [
                literal('the machine is primed for '),
                substitution(flavor, 'flavor', { rowRendered: flavor }),
              ],
              {
                attachments: [
                  { label: 'brew log', content: `purge ${flavor}`, contentType: 'text' },
                  { label: 'settings', content: '{}', contentType: 'json' },
                ],
              },
            ),
          ],
        })),
      ),
    );
    expect(scenario.steps[0]?.attachments).toEqual([
      { label: 'brew log', content_type: 'text', column_id: 'attachment:0' },
      { label: 'settings', content: '{}', content_type: 'json' },
    ]);
    expect(scenario.parameters?.cases.map((c) => c.values[1])).toEqual([
      { label: 'brew log', content: 'purge vanilla', content_type: 'text' },
      { label: 'brew log', content: 'purge mocha', content_type: 'text' },
    ]);
  });

  test('promotes a varying image to a column and keeps an identical one inline', () => {
    const image = (label: string, digit: string, contentType: ImageType = 'image/png') => ({
      label,
      contentType,
      sha256: digit.repeat(64),
    });
    const scenario = grouped(
      cases(
        'Paying $euros',
        ['1', '2'].map((euros) => ({
          cells: { euros },
          steps: [
            step('then', [literal('the cart shows it')], {
              attachments: [
                image('Cart', euros),
                image('Logo', 'a'),
                image('Icon', 'b', euros === '1' ? 'image/svg+xml' : 'image/webp'),
              ],
            }),
          ],
        })),
      ),
    );
    const file = (digit: string, extension: string) => ({
      path: `report.json.attachments/${digit.repeat(64)}.${extension}`,
      sha256: digit.repeat(64),
    });
    expect(scenario.steps[0]?.attachments).toEqual([
      { label: 'Cart', content_type: 'image/png', column_id: 'attachment:0' },
      { label: 'Logo', content_type: 'image/png', ...file('a', 'png') },
      { label: 'Icon', content_type: 'image/svg+xml', column_id: 'attachment:1' },
    ]);
    expect(scenario.parameters?.cases.map((c) => c.values.slice(1))).toEqual([
      [
        { label: 'Cart', content_type: 'image/png', ...file('1', 'png') },
        { label: 'Icon', content_type: 'image/svg+xml', ...file('b', 'svg') },
      ],
      [
        { label: 'Cart', content_type: 'image/png', ...file('2', 'png') },
        { label: 'Icon', content_type: 'image/webp', ...file('b', 'webp') },
      ],
    ]);
  });

  test('an extra occurrence of a label gets a column of its own with a blank baseline cell', () => {
    const scenario = grouped(
      cases('Logging $n', [
        {
          cells: { n: '1' },
          steps: [step('then', [literal('it logs')], { attachments: [log('a')] })],
        },
        {
          cells: { n: '2' },
          steps: [step('then', [literal('it logs')], { attachments: [log('a'), log('b')] })],
        },
      ]),
    );
    expect(scenario.parameters?.columns.map((c) => c.id)).toEqual(['n', 'attachment:0']);
    expect(scenario.parameters?.cases.map((c) => c.values[1])).toEqual([
      null,
      { label: 'log', content: 'b', content_type: 'text' },
    ]);
  });

  test('a param column takes the rendering every slot bound to it agrees on', () => {
    const scenario = grouped(
      cases(
        'Paying $euros',
        ['1', '2'].map((euros) => ({
          cells: { euros },
          steps: [
            step('when', [
              literal('I pay '),
              substitution(`${euros}.00`, 'euros', { rowRendered: `${euros}.00` }),
            ]),
          ],
        })),
      ),
    );
    expect(scenario.steps[0]?.narration.text).toBe('I pay {euros}');
    expect(scenario.parameters?.cases.map((c) => c.values)).toEqual([['1.00'], ['2.00']]);
  });

  test('a slot bound to a row key that reads unlike its cell gets a derived column', () => {
    const scenario = grouped(
      cases(
        'Paying $euros',
        ['1', '2'].map((euros) => ({
          cells: { euros },
          steps: [
            step('when', [
              literal('I pay '),
              substitution(`${euros}.00`, 'euros', { rowRendered: `${euros}.00` }),
              literal(' or '),
              substitution(euros, 'euros', { rowRendered: euros }),
            ]),
          ],
        })),
      ),
    );
    expect(scenario.steps[0]?.narration.text).toBe('I pay {euros #2} or {euros}');
    expect(scenario.parameters?.cases.map((c) => c.values)).toEqual([
      ['1', '1.00'],
      ['2', '2.00'],
    ]);
  });

  test('phrased slots over one varying local share a derived column', () => {
    const ready = { true: 'is ready', false: 'is waiting' };
    const scenario = grouped(
      cases(
        'Brewing $flavor',
        ['vanilla', 'mocha'].map((flavor, i) => {
          const slot = substitution(i ? ready.false : ready.true, 'ready', { phrases: ready });
          return {
            cells: { flavor },
            steps: [
              step('when', [literal('the cup '), slot]),
              step('then', [literal('the cup still '), slot]),
            ],
          };
        }),
      ),
    );
    expect(scenario.parameters?.columns.map((c) => c.id)).toEqual(['flavor', 'derived:0']);
    expect(scenario.steps.map((s) => s.narration.text)).toEqual([
      'the cup {is ready / is waiting}',
      'the cup still {is ready / is waiting}',
    ]);
  });

  test('no case passed: the first case that recorded steps leads, and no rule fires', () => {
    const scenario = grouped(
      cases('Paying $euros', [
        { ...paying('1', false), status: 'skipped', reason: 'later' },
        { ...paying('2', true), status: 'failed' },
      ]),
    );
    expect(scenario.status).toBe('failed');
    expect(scenario.steps).toHaveLength(2);
    expect(
      scenario.parameters?.cases.map((c) => [c.status, c.reason, c.error?.message ?? null]),
    ).toEqual([
      ['skipped', 'later', null],
      ['failed', null, 'boom'],
    ]);
  });

  test('no case passed: a case that got through its setup leads one that did not', () => {
    const shop = plain('given', 'a shop');
    const scenario = grouped(
      cases('Paying $euros', [
        { cells: { euros: '1' }, steps: [shop], status: 'error', setupPassed: false },
        { cells: { euros: '2' }, steps: [shop, plain('when', 'I pay')], status: 'failed' },
      ]),
    );
    expect(scenario.steps).toHaveLength(2);
  });

  test('no case got through its setup: the first that recorded steps leads', () => {
    const stopped = { status: 'error', setupPassed: false } as const;
    const scenario = grouped(
      cases('Paying $euros', [
        { cells: { euros: '1' }, steps: [], ...stopped },
        { cells: { euros: '2' }, steps: [plain('given', 'a shop')], ...stopped },
      ]),
    );
    expect(scenario.steps).toHaveLength(1);
  });

  test('a case whose setup failed may lack a step in the middle', () => {
    const [shop, guest] = [plain('given', 'an open shop'), plain('given', 'a signed-in guest')];
    const scenario = grouped(
      cases('Paying $euros', [
        { cells: { euros: '1' }, steps: [shop, guest] },
        { cells: { euros: '2' }, steps: [guest], status: 'error', setupPassed: false },
      ]),
    );
    expect(scenario.steps).toHaveLength(2);
    expect(scenario.parameters?.cases.map((c) => c.status)).toEqual(['passed', 'error']);
  });

  test('rolls up the status: failed before error before xfailed before passed', () => {
    expect(
      grouped(
        cases('Paying $euros', [paying('1', false), { ...paying('2', true), status: 'failed' }]),
      ).status,
    ).toBe('failed');
    expect(
      grouped(
        cases('Paying $euros', [paying('1', false), { ...paying('2', true), status: 'skipped' }]),
      ).status,
    ).toBe('passed');
  });

  test('cells print objects with the value printer', () => {
    const scenario = grouped(
      cases('Opening at $when', [
        { cells: { when: '2026-01-02T00:00:00.000Z' }, steps: [plain('when', 'the shop opens')] },
        { cells: { when: '2026-01-03T00:00:00.000Z' }, steps: [plain('when', 'the shop opens')] },
      ]),
    );
    expect(scenario.parameters?.cases.map((c) => c.values)).toEqual([
      ['2026-01-02T00:00:00.000Z'],
      ['2026-01-03T00:00:00.000Z'],
    ]);
  });

  test('a title that could not be read reports one scenario per case, with a warning', () => {
    const results = cases('Paying $euros', [paying('1', false), paying('2', true)]).map((r) => ({
      ...r,
      meta: { ...r.meta, title: null },
    }));
    const { report, warnings } = buildReport(results, context);
    expect(report.scenarios.map((s) => s.case_identity?.id)).toEqual(['1, false', '2, true']);
    expect(warnings.join('\n')).toContain('could not be read');
  });

  test('groupCases: false reports one scenario per case', () => {
    const results = cases('Paying $euros', [paying('1', false), paying('2', true)]).map((r) => ({
      ...r,
      meta: { ...r.meta, groupCases: false },
    }));
    expect(buildReport(results, context).report.scenarios).toHaveLength(2);
  });
});

describe('a case that did not pass', () => {
  const costs = (price: string, expression = 'price', ...attachments: ReturnType<typeof log>[]) =>
    step('then', [literal('it costs '), substitution(price, expression)], { attachments });
  const values = (scenario: Scenario) => scenario.parameters?.cases.map((c) => c.values);
  const columns = (scenario: Scenario) => scenario.parameters?.columns.map((c) => c.id);
  const stored = (content: string, label = 'log') => ({ label, content, content_type: 'text' });

  test(
    'A failed case shows its own values and attachments in the parameter table',
    scenario(),
    () => {
      Given`a passed ${gj.case} that costs 2 and a failed one that costs 9, each with its log`;
      const results = cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [costs('2', 'price', log('total 2'))] },
        { cells: { size: 'L' }, steps: [costs('9', 'price', log('total 9'))], status: 'failed' },
      ]);
      When`the ${gj.report} is built from them`;
      const built = grouped(results);
      Then`the price and the log each point at a column`;
      expect(columns(built)).toEqual(['size', 'derived:0', 'attachment:0']);
      expect(built.steps[0]?.narration.parts[1]).toMatchObject({ column_id: 'derived:0' });
      expect(built.steps[0]?.attachments).toEqual([
        { label: 'log', content_type: 'text', column_id: 'attachment:0' },
      ]);
      Then`each row holds what its ${gj.case} narrated and attached`;
      expect(values(built)).toEqual([
        ['S', '2', stored('total 2')],
        ['L', '9', stored('total 9')],
      ]);
    },
  );

  test('shows its own values where no case passed', () => {
    const built = grouped(
      cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [costs('2')], status: 'failed' },
        { cells: { size: 'L' }, steps: [costs('9')], status: 'xfailed' },
      ]),
    );
    expect(values(built)).toEqual([
      ['S', '2'],
      ['L', '9'],
    ]);
  });

  test('has no value from where it stopped or took another path', () => {
    const order = plain('when', 'I order');
    const built = grouped(
      cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [order, costs('2')] },
        { cells: { size: 'M' }, steps: [order, costs('3')] },
        { cells: { size: 'L' }, steps: [order], status: 'failed' },
        { cells: { size: 'XL' }, steps: [order, order, costs('9')], status: 'failed' },
      ]),
    );
    expect(values(built)).toEqual([
      ['S', '2'],
      ['M', '3'],
      ['L', null],
      ['XL', null],
    ]);
  });

  test.for(['order.total', null])(
    'refuses nothing over a substitution of %s that only it varies',
    (expression) => {
      const total = (price: string) =>
        step('then', [literal('it costs '), substitution(price, expression)]);
      const built = grouped(
        cases('Ordering $size', [
          { cells: { size: 'S' }, steps: [total('2')] },
          { cells: { size: 'L' }, steps: [total('9')], status: 'failed' },
        ]),
      );
      expect(built.steps[0]?.narration.text).toBe('it costs 2');
      expect(columns(built)).toEqual(['size']);
    },
  );

  test('shows what it narrated where it rebinds a row key', () => {
    const order = (size: string, rowRendered: string) =>
      step('when', [literal('I order '), substitution(size, 'size', { rowRendered })]);
    const built = grouped(
      cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [order('S', 'S')] },
        { cells: { size: 'L' }, steps: [order('XL', 'L')], status: 'failed' },
      ]),
    );
    expect(columns(built)).toEqual(['size', 'derived:0']);
    expect(values(built)).toEqual([
      ['S', 'S'],
      ['L', 'XL'],
    ]);
  });

  test('adds no column where it stopped between two phrases of one Boolean', () => {
    const cup = (served: boolean) =>
      step('then', [
        literal('it '),
        substitution(served ? phrases.true : phrases.false, 'served', { phrases }),
      ]);
    const built = grouped(
      cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [cup(true), cup(true)] },
        { cells: { size: 'M' }, steps: [cup(false), cup(false)] },
        { cells: { size: 'L' }, steps: [cup(false)], status: 'failed' },
      ]),
    );
    expect(values(built)).toEqual([
      ['S', true],
      ['M', false],
      ['L', false],
    ]);
  });

  test('leaves an attachment inline that it did not come to', () => {
    const built = grouped(
      cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [costs('2', 'price', log('same'))] },
        { cells: { size: 'L' }, steps: [costs('2')], status: 'failed' },
      ]),
    );
    expect(built.steps[0]?.attachments).toEqual([stored('same')]);
    expect(columns(built)).toEqual(['size']);
  });

  test('gives a label that only it attaches a column without a badge', () => {
    // Such as the response a test attaches when a call goes wrong.
    const built = grouped(
      cases('Ordering $size', [
        { cells: { size: 'S' }, steps: [costs('2')] },
        {
          cells: { size: 'L' },
          steps: [costs('2', 'price', log('500', 'response'))],
          status: 'failed',
        },
      ]),
    );
    expect(built.steps[0]?.attachments).toEqual([]);
    expect(columns(built)).toEqual(['size', 'attachment:0']);
    expect(values(built)).toEqual([
      ['S', null],
      ['L', stored('500', 'response')],
    ]);
  });
});

describe('grouping cases whose title holds substitutions', () => {
  const pieces: TitlePiece[] = [
    { literal: 'Paying ' },
    { substitution: '${euros}', shape: { kind: 'name', text: 'euros' } },
    { literal: ' euros' },
  ];
  const titled = (specs: CaseSpec[], scenarioId: string, title: TitlePiece[]) =>
    cases('', specs, scenarioId).map((c) => ({ ...c, meta: { ...c.meta, title } }));

  test('the scenario shows its column as a placeholder, a second one of its title a number', () => {
    const paying = (id: string) =>
      titled([{ cells: { euros: '1' } }, { cells: { euros: '2' } }], id, pieces);
    const { report } = buildReport([...paying('a'), ...paying('b')], context);
    expect(report.scenarios.map((s) => s.narration.text)).toEqual([
      'Paying {euros} euros',
      'Paying {euros} euros (2)',
    ]);
    expect(report.scenarios[0]?.narration.parts[1]).toMatchObject({ column_id: 'euros' });
  });

  test('a conditional over Boolean row values reads both phrases', () => {
    const phrased: TitlePiece[] = [
      { literal: 'The coffee ' },
      {
        substitution: "${served ? 'is served' : 'is refused'}",
        shape: { kind: 'phrase', name: 'served', whenTrue: 'is served', whenFalse: 'is refused' },
      },
    ];
    const results = titled(
      [{ cells: { served: true } }, { cells: { served: false } }],
      'a',
      phrased,
    );
    const [grouped] = buildReport(results, context).report.scenarios;
    expect(grouped?.narration.parts[1]).toEqual({
      name: 'served',
      column_id: 'served',
      literal: false,
      phrases: { true: 'is served', false: 'is refused' },
    });
  });

  test('a conditional over a value that is no Boolean fails the run as written', () => {
    const substitution = "${euros ? 'a' : 'b'}";
    const phrased: TitlePiece[] = [
      { substitution, shape: { kind: 'phrase', name: 'euros', whenTrue: 'a', whenFalse: 'b' } },
    ];
    expect(() => buildReport(titled([{ cells: { euros: '1' } }], 'a', phrased), context)).toThrow(
      `${substitution} in the title of 'coffee.test.ts > ${substitution}' words a Boolean, but case [1] binds it to '1'. Make the row value a Boolean, or drop the phrase and let the column hold the value.`,
    );
  });
});
