import { describe, expect, test } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { type SlugParts, uniqueSlugs } from '../src/report/slugs.ts';

function parts(name: string, parents: string[] = [], tail = '', fallback = ''): SlugParts {
  return { name, tail, parents, fallback: fallback || parents.join('/') };
}

const SLUG_PATTERN = /^[^&=+#%\s]+$/u;

describe('uniqueSlugs', () => {
  test('a unique name is the slug', () => {
    expect(uniqueSlugs(new Map([['k', parts('cart/adds', ['web'])]]))).toEqual(
      new Map([['k', 'cart/adds']]),
    );
  });

  test('Colliding names take their tails, then their parents', scenario(), () => {
    Given`three ${Gj.Scenario.l.s} whose titles fold to the ${Gj.Slug.l} cart/adds`;
    const name = 'cart/adds';
    Given`two of them sit under web, with the tails [a] and [b], and the third under api, with the tail [a]`;
    const colliding = new Map([
      [1, parts(name, ['web'], '[a]', '1')],
      [2, parts(name, ['web'], '[b]', '2')],
      [3, parts(name, ['api'], '[a]', '3')],
    ]);
    When`each gets its ${Gj.Slug.l}`;
    const slugs = uniqueSlugs(colliding);
    Then`the tail [b] alone tells its ${Gj.Scenario.l} apart`;
    expect(slugs.get(2)).toBe('cart/adds[b]');
    Then`the two with the tail [a] take their parents too`;
    expect([slugs.get(1), slugs.get(3)]).toEqual(['web/cart/adds[a]', 'api/cart/adds[a]']);
  });

  test('colliding names with equal tails take their parents, innermost first', () => {
    const slugs = uniqueSlugs(
      new Map([
        ['a', parts('x/y', ['tests', 'a'])],
        ['b', parts('x/y', ['tests', 'b'])],
      ]),
    );
    expect(slugs).toEqual(
      new Map([
        ['a', 'a/x/y'],
        ['b', 'b/x/y'],
      ]),
    );
  });

  test.for(['a&b', 'a#b', 'a+b', 'a=b', 'a b', 'a\tb', '=+&# '])(
    'every unique slug of %j passes the reader check',
    (name) => {
      const slugs = uniqueSlugs(
        new Map([
          ['one', parts(name, ['x y'], '', 'x y > a&b')],
          ['two', parts(name, ['x y'], '', 'x y > a#b')],
          ['three', parts(name, [], '', name)],
        ]),
      );
      expect(new Set(slugs.values()).size).toBe(3);
      for (const slug of slugs.values()) expect(slug).toMatch(SLUG_PATTERN);
    },
  );

  test('a fallback ordinal skips a slug another scenario settled on', () => {
    const slugs = uniqueSlugs(
      new Map([
        ['a', parts('x', [], '', 'f')],
        ['b', parts('x', [], '', 'f')],
        ['c', parts('f-1')],
      ]),
    );
    expect(slugs).toEqual(
      new Map([
        ['a', 'f-2'],
        ['b', 'f-3'],
        ['c', 'f-1'],
      ]),
    );
  });

  test('keeps letters of every script', () => {
    expect(uniqueSlugs(new Map([['k', parts('kaffee/zahlen-für-kaffee')]]))).toEqual(
      new Map([['k', 'kaffee/zahlen-für-kaffee']]),
    );
  });
});
