import { expect, test } from 'vitest';
import { tagList } from '../src/tags.ts';

test.for<[string, unknown, string[]]>([
  ['none', undefined, []],
  ['one string', 'checkout', ['checkout']],
  ['a list', ['checkout', 'slow'], ['checkout', 'slow']],
])('%s is a list of tags', ([, tags, list]) => {
  expect(tagList(tags)).toEqual(list);
});

test.for<[unknown, string]>([
  [42, '42'],
  [null, 'null'],
  [['checkout', 42], "[ 'checkout', 42 ]"],
])('tags that are no strings are refused: %s', ([tags, got]) => {
  expect(() => tagList(tags)).toThrow(
    `scenario({ tags }) takes a string or a list of them; got ${got}.`,
  );
});
