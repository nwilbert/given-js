import { describe, expect, test } from 'vitest';
import { Given, scenario as narrated, Then, When } from '@given-js/vitest';
import { gj } from '../../../glossary.generated.ts';
import { term } from '@given-js/core';
import { piecesText } from '@given-js/core/adapter';
import { annotationOf, type GivenAnnotation } from '../src/recording.ts';
import { rowOf, scenario, type ScenarioDetails } from '../src/scenario.ts';

const TEST = { line: 9, column: 3 };
const DESCRIBE = { line: 1, column: 1 };

/** A details annotation as Playwright gives it, with where the test or describe was declared. */
const located = (details: ScenarioDetails, at: typeof TEST) => ({
  ...details.annotation,
  location: { file: 'coffee.spec.ts', ...at },
});

/** Stands in for Playwright's `test(title, details, body)`. */
function declared(_title: string, details: ScenarioDetails): GivenAnnotation {
  const given = annotationOf([located(details, TEST)], TEST);
  if (!given) throw new Error('no annotation');
  return given;
}

describe('scenario(…)', () => {
  test("marks the test with Playwright's own tag and annotation", () => {
    expect(scenario({ tags: ['checkout', '@slow'] }).tag).toEqual(['@checkout', '@slow', '@given']);
    expect(declared('Paying', scenario({ tags: ['checkout', '@slow'] }))).toMatchObject({
      tags: ['checkout', 'slow'],
      groupCases: true,
      row: null,
    });
  });

  test('One tag needs no list', narrated(), () => {
    Given`a ${gj.scenario} whose \`tags\` are one string`;
    const tags = 'checkout';
    When`its test is declared`;
    const given = declared('Paying', scenario({ tags }));
    Then`the ${gj.scenario} has that one ${gj.tag}`;
    expect(given.tags).toEqual(['checkout']);
  });

  test('tags that are no strings are refused', () => {
    expect(() => declared('Paying', scenario({ tags: 42 as unknown as string }))).toThrow(
      'scenario({ tags }) takes a string or a list of them; got 42.',
    );
  });

  test("a row's test carries its cells, its title as written and the row itself", () => {
    const row = { euros: 2, served: true };
    const given = declared(`Paying ${String(row.euros)} euros`, scenario({ row }));
    expect(given.row?.cells).toEqual({ euros: '2', served: true });
    expect(piecesText(given.title ?? [])).toBe('Paying ${String(row.euros)} euros');
    expect(rowOf(given.key)).toBe(row);
  });

  test('the title carries the term refs it names, and how it reads with its row', () => {
    const { euros, served } = { euros: 2, served: false };
    const given = declared(
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions -- as a suite writes it
      `A ${term('Guest', 'guest')} pays ${euros} and ${served ? 'drinks' : 'leaves'}`,
      scenario({ row: { euros, served } }),
    );
    expect(given.title).toContainEqual({
      substitution: "${term('Guest', 'guest')}",
      term: { name: 'Guest', display: 'guest' },
    });
    expect(given.filledTitle).toBe('A guest pays 2 and leaves');
  });

  test('a title that names something else than its row keys has no text of its own', () => {
    const [euros, total] = ['2', '5'];
    const given = declared(`Paying ${euros} of ${total}`, scenario({ row: { euros } }));
    expect(given.filledTitle).toBeNull();
  });

  test('the tests of one loop share their call site', () => {
    const [one, two] = [1, 2].map((euros) =>
      declared(`Paying ${String(euros)}`, scenario({ row: { euros } })),
    );
    expect(one?.site).toEqual(two?.site);
    expect(one?.key).not.toBe(two?.key);
  });

  test("a scenario(…) outside a test's options is refused, naming its line", () => {
    expect(() => {
      const shared = scenario();
      return shared;
    }).toThrow(
      /^scenario\(…\) at packages[\\/]playwright[\\/]test[\\/]scenario\.test\.ts:\d+ is not in a test's options/,
    );
  });

  test.each([[[1, 2]], [null], [2]])('a row that is no object is refused: %j', (row) => {
    expect(() => declared('Paying', scenario({ row: row as unknown as object }))).toThrow(
      'a row is an object',
    );
  });
});

test('a test without scenario(…) has no annotation of ours', () => {
  expect(annotationOf([{ type: 'skip', description: 'later' }], TEST)).toBeNull();
});

test("a describe's scenario(…) adds its tags to the test's own, which says the rest", () => {
  const given = annotationOf(
    [
      located(scenario({ tags: ['slow'], groupCases: false, row: { cups: 2 } }), DESCRIBE),
      located(scenario({ tags: ['fast', 'slow'], row: { cups: 1 } }), TEST),
    ],
    TEST,
  );
  expect(given).toMatchObject({ tags: ['slow', 'fast'], groupCases: true });
  expect(given?.row?.cells).toEqual({ cups: '1' });
});

test('a test in a describe with scenario(…) takes its options, but not its row', () => {
  const given = annotationOf(
    [located(scenario({ tags: ['slow'], groupCases: false, row: { cups: 2 } }), DESCRIBE)],
    TEST,
  );
  expect(given).toMatchObject({ tags: ['slow'], groupCases: false });
  expect([given?.row, given?.title, given?.filledTitle]).toEqual([null, null, null]);
});
