import { afterEach, describe, expect, test } from 'vitest';
import { caseRow, customIdOf, named } from '../src/record/case-row.ts';
import {
  cases,
  claimScenario,
  forgetFiles,
  rowsFor,
  takeUnclaimedRows,
} from '../src/record/cases.ts';
import { siteOf } from './source-support.ts';

afterEach(() => {
  takeUnclaimedRows();
});

describe('cases', () => {
  test('returns its rows unchanged', () => {
    const rows = [{ euros: 1 }, { euros: 2 }];
    expect(cases(rows)).toBe(rows);
  });

  test('refuses array rows', () => {
    expect(() => cases([[1, false]])).toThrow('rows are objects with the same keys');
  });

  test('takes rows whose keys come in another order', () => {
    const rows = [
      { euros: 1, served: false },
      { served: true, euros: 2 },
    ];
    expect(cases(rows)).toBe(rows);
  });

  test('refuses rows whose keys differ', () => {
    expect(() => cases<object>([{ euros: 1 }, { cents: 100 }])).toThrow(
      'rows are objects with the same keys',
    );
  });

  test('rows no scenario(…) takes are reported once', () => {
    cases([{ euros: 1 }]);
    expect(takeUnclaimedRows()?.message).toContain('never taken by a scenario(…)');
    expect(takeUnclaimedRows()).toBeNull();
  });

  test('forgetFiles drops the rows of the files a worker ran', () => {
    cases([{ euros: 1 }]);
    const { scenarioId } = claimScenario(null);
    expect(rowsFor(scenarioId)).toHaveLength(1);
    forgetFiles();
    expect(rowsFor(scenarioId)).toBeUndefined();
  });

  test('a title keeps its substitutions', () => {
    expect(claimScenario(siteOf('scenario(), () => {});\n  test.for')).title).toMatchObject([
      { literal: 'Held ' },
      { substitution: '${1}' },
    ]);
  });

  test('rows pending for a test.each without cases(…) name where cases(…) belongs', () => {
    cases([{ euros: 1 }]);
    expect(() => claimScenario(siteOf('scenario(), ({ euros }) => {});\n});'))).toThrow(
      'write cases(…) inside the parentheses of the test.each(…)',
    );
  });

  test('rows written outside a test.for are never taken by the cases(…) inside it', () => {
    cases([{ euros: 1 }]);
    expect(() => claimScenario(siteOf('scenario(), ({ euros }) => {});\n  test.each'))).toThrow(
      'never taken by a scenario(…)',
    );
  });

  test('a second cases(…) before any scenario(…) takes the first rows throws', () => {
    cases([{ euros: 1 }]);
    expect(() => cases([{ euros: 2 }])).toThrow('never taken by a scenario(…)');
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
