import { describe, expect, test } from 'vitest';
import type { ScenarioResult } from '../src/capture.ts';
import { withSharedColumns } from '../src/grouping/rows.ts';
import { cases, type CaseSpec } from './grouping-support.ts';

const rowsOf = (results: ScenarioResult[]) =>
  withSharedColumns(results).map(({ row }) => [Object.entries(row?.cells ?? {}), row?.customId]);

const inProject = (project: string, specs: CaseSpec[]) =>
  cases('Paying $euros €', specs).map((result) => ({ ...result, project }));

describe("a scenario's rows", () => {
  test("take the first one's key order", () => {
    const results = cases('Paying $euros €', [
      { cells: { euros: '1', served: false } },
      { cells: { served: true, euros: '2' } },
    ]);
    expect(rowsOf(results).map(([cells]) => cells)).toEqual([
      [
        ['euros', '1'],
        ['served', false],
      ],
      [
        ['euros', '2'],
        ['served', true],
      ],
    ]);
  });

  test("take the first one's key order in a scenario of each case, so its case IDs do too", () => {
    const results = cases('Paying $euros €', [
      { cells: { euros: '1', served: false } },
      { cells: { served: true, euros: '2' } },
    ]).map((r) => ({ ...r, meta: { ...r.meta, groupCases: false } }));
    expect(withSharedColumns(results).map(({ row }) => Object.keys(row?.cells ?? {}))).toEqual([
      ['euros', 'served'],
      ['euros', 'served'],
    ]);
  });

  test('with other keys are refused, unless each case is a scenario of its own', () => {
    const results = cases('Paying', [{ cells: { euros: '1' } }, { cells: { cents: '100' } }]);
    expect(() => withSharedColumns(results)).toThrow(
      'the rows of "Paying" have different keys (euros, then cents)',
    );
    const more = cases('Paying', [{ cells: { euros: '1' } }, { cells: { euros: '2', ok: true } }]);
    expect(() => withSharedColumns(more)).toThrow('different keys');
    const apart = results.map((r) => ({ ...r, meta: { ...r.meta, groupCases: false } }));
    expect(withSharedColumns(apart)).toEqual(apart);
  });
});

describe('a project', () => {
  const specs = [{ cells: { euros: '1' }, customId: 'a-euro-short' }, { cells: { euros: '2' } }];

  test('is no parameter while the scenario ran in one', () => {
    const results = inProject('desktop', specs);
    expect(withSharedColumns(results)).toEqual(results);
  });

  test('is the first parameter once it ran in two, and leads a custom ID', () => {
    const results = [...inProject('desktop', specs), ...inProject('phone', specs)];
    const cells = (project: string, euros: string) => [
      ['project', project],
      ['euros', euros],
    ];
    expect(rowsOf(results)).toEqual([
      [cells('desktop', '1'), 'desktop, a-euro-short'],
      [cells('desktop', '2'), null],
      [cells('phone', '1'), 'phone, a-euro-short'],
      [cells('phone', '2'), null],
    ]);
  });

  test('gives a scenario without rows one for each', () => {
    const plain = (project: string) =>
      inProject(project, [{ cells: {} }]).map((result) => ({ ...result, row: null }));
    expect(rowsOf([...plain('desktop'), ...plain('phone')])).toEqual([
      [[['project', 'desktop']], null],
      [[['project', 'phone']], null],
    ]);
  });

  test('without a name is shown as such', () => {
    const results = [...inProject('', specs), ...inProject('phone', specs)];
    expect(rowsOf(results)[0]).toEqual([
      [
        ['project', '(unnamed)'],
        ['euros', '1'],
      ],
      '(unnamed), a-euro-short',
    ]);
  });

  test('takes the place of no row key', () => {
    const own = [{ cells: { project: 'x' } }];
    expect(() => withSharedColumns([...inProject('a', own), ...inProject('b', own)])).toThrow(
      'has the key project',
    );
  });
});
