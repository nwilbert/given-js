import { describe, expect, test } from 'vitest';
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

  test('colliding names take their tails, then their parents', () => {
    const slugs = uniqueSlugs(
      new Map([
        [1, parts('cart/adds', ['web'], '[a]', '1')],
        [2, parts('cart/adds', ['web'], '[b]', '2')],
        [3, parts('cart/adds', ['api'], '', '3')],
      ]),
    );
    expect(slugs).toEqual(
      new Map([
        [1, 'cart/adds[a]'],
        [2, 'cart/adds[b]'],
        [3, 'cart/adds'],
      ]),
    );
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
