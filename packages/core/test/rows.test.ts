import { describe, expect, test } from 'vitest';
import { caseRow, customIdOf, named } from '../src/record/case-row.ts';
import { claimScenario, forgetFiles, rowsFor } from '../src/record/rows.ts';
import { siteOf } from './source-support.ts';

const PAYING = 'scenario({ rows: payments })';
const EACH = 'scenario(), ({ euros })';
const PLAIN = 'scenario(), () => {});\n  test.for';

describe('claimScenario', () => {
  test("keeps a test.for's rows for its cases, until the worker's file ends", () => {
    const rows = [{ euros: 1 }, { euros: 2 }];
    const { scenarioId } = claimScenario(siteOf(PAYING), rows);
    expect(rowsFor(scenarioId)).toBe(rows);
    forgetFiles();
    expect(rowsFor(scenarioId)).toBeUndefined();
  });

  test('takes rows whose keys come in another order, and none at all', () => {
    const rows = [
      { euros: 1, served: false },
      { served: true, euros: 2 },
    ];
    expect(rowsFor(claimScenario(null, rows).scenarioId)).toBe(rows);
    expect(rowsFor(claimScenario(null, []).scenarioId)).toEqual([]);
    expect(rowsFor(claimScenario(null).scenarioId)).toBeUndefined();
  });

  test.for<[string, readonly object[]]>([
    ['array rows', [[1, false]]],
    ['rows whose keys differ', [{ euros: 1 }, { cents: 100 }]],
    ['rows that are no array', { euros: 1 } as unknown as object[]],
  ])('refuses %s', ([, rows]) => {
    expect(() => claimScenario(null, rows)).toThrow(
      'scenario({ rows }): rows are an array of objects with the same keys, which become the parameter table’s columns.',
    );
  });

  test('refuses a test.for or test.each whose rows no scenario(…) names', () => {
    expect(() => claimScenario(siteOf(EACH))).toThrow(
      /steps\.ts:\d+: name the rows of this test\.each\(…\) in its scenario\(\{ rows \}\), so Given\.js knows each case's row\.$/,
    );
  });

  test('refuses rows that are not those of the test.for', () => {
    expect(() => claimScenario(siteOf('scenario({ rows: refunds'), [{ euros: 1 }])).toThrow(
      /steps\.ts:\d+: this test\.for\(…\) runs over other rows than its scenario\(\{ rows \}\) names\. Give both the same variable: test\.for\(rows\)\('…', scenario\(\{ rows \}\), …\)\.$/,
    );
  });

  test("refuses a plain test's rows", () => {
    expect(() => claimScenario(siteOf(PLAIN), [{ euros: 1 }])).toThrow(
      /steps\.ts:\d+: scenario\(\{ rows \}\) names the rows of a test\.for\(…\) or test\.each\(…\), and this test has none\.$/,
    );
  });

  test('a title keeps its substitutions', () => {
    expect(claimScenario(siteOf(PLAIN)).title).toMatchObject([
      { literal: 'Held ' },
      { substitution: '${1}' },
    ]);
  });
});

describe('named', () => {
  test('keeps the row and its own keys, with the custom ID beside them', () => {
    const row = { euros: 1, served: false };
    const result = named('a-euro-short', row);
    expect(result).toBe(row);
    expect(Object.keys(result)).toEqual(['euros', 'served']);
    expect(customIdOf(result)).toBe('a-euro-short');
    expect(customIdOf({ euros: 2 })).toBeNull();
  });
});

describe('caseRow', () => {
  test('prints each cell in the order of the keys, a Boolean kept as one', () => {
    const row = named('short', { served: false, euros: 1.5, items: ['tea'] });
    expect(caseRow(row, ['euros', 'served', 'items'])).toEqual({
      cells: { euros: '1.5', served: false, items: "[ 'tea' ]" },
      customId: 'short',
    });
  });
});
