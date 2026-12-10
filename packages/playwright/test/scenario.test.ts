import { describe, expect, test } from 'vitest';
import { piecesText } from '@given-js/core';
import { annotationOf, type GivenAnnotation } from '../src/recording.ts';
import { rowOf, scenario, type ScenarioDetails } from '../src/scenario.ts';

/** Stands in for Playwright's `test(title, details, body)`. */
function declared(_title: string, details: ScenarioDetails): GivenAnnotation {
  const given = annotationOf([details.annotation]);
  if (!given) throw new Error('no annotation');
  return given;
}

describe('scenario(…)', () => {
  test("marks the test with Playwright's own tag and annotation", () => {
    const details = scenario({ tags: ['checkout', '@slow'] });
    expect(details.tag).toEqual(['@checkout', '@slow', '@given']);
    expect(declared('Paying', details)).toMatchObject({
      tags: ['checkout', 'slow'],
      groupCases: true,
      title: null,
      row: null,
    });
  });

  test("a row's test carries its cells, its title as written and the row itself", () => {
    const row = { euros: 2, served: true };
    const given = declared(`Paying ${String(row.euros)} euros`, scenario({ row }));
    expect(given.row?.cells).toEqual({ euros: '2', served: true });
    expect(piecesText(given.title ?? [])).toBe('Paying ${String(row.euros)} euros');
    expect(rowOf(given.key)).toBe(row);
  });

  test('the tests of one loop share their call site', () => {
    const [one, two] = [1, 2].map((euros) =>
      declared(`Paying ${String(euros)}`, scenario({ row: { euros } })),
    );
    expect(one?.site).toEqual(two?.site);
    expect(one?.key).not.toBe(two?.key);
  });

  test.each([[[1, 2]], [null], [2]])('a row that is no object is refused: %j', (row) => {
    expect(() => scenario({ row: row as unknown as object })).toThrow('a row is an object');
  });
});

test('a test without scenario(…) has no annotation of ours', () => {
  expect(annotationOf([{ type: 'skip', description: 'later' }])).toBeNull();
});

test("a describe's scenario(…) adds its tags to the test's own, which says the rest", () => {
  const block = scenario({ tags: ['slow'], groupCases: false });
  const own = scenario({ tags: ['fast', 'slow'], row: { cups: 1 } });
  const given = annotationOf([block.annotation, own.annotation]);
  expect(given).toMatchObject({ tags: ['slow', 'fast'], groupCases: true });
  expect(given?.row?.cells).toEqual({ cups: '1' });
});
