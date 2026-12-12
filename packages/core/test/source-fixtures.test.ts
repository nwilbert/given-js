import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { readFixtures, readUses } from '../src/source/fixtures.ts';
import { siteIn } from '../../../test/source-site.ts';

const file = fileURLToPath(new URL('fixtures/source/fixtures.ts', import.meta.url));
const at = (needle: string) => siteIn(file, needle);
const notDeclared = 'its function is not declared in its file';
const notLiterals = 'its options are no object literal';
const notLiteral = { unread: 'it is not a literal' };

describe('readFixtures', () => {
  test("reads each fixture's name, what its function destructures, and its options as written, a value that is no literal as unread", () => {
    expect(readFixtures(at('extend<'))).toEqual({
      fixtures: [
        {
          name: 'tank',
          uses: ['beans', 'water'],
          options: { scope: 'worker', title: 'Fill the tank', timeout: 5000 },
        },
        { name: 'cup', uses: ['tank'], options: null },
        { name: 'mug', uses: ['cup'], options: { auto: true } },
        { name: 'lid', uses: ['cup'], options: null },
        { name: 'saucer', uses: ['cup', 'tank'], options: null },
        { name: 'spoon', uses: [], options: null },
        { name: 'locale', uses: [], options: { option: true } },
        { name: 'kettle', uses: [], options: null },
        { name: 'none', uses: [], options: null },
        { name: 'imported', unread: notDeclared, options: null },
        { name: 'built', unread: notDeclared, options: null },
        { name: 'rest', unread: 'its first parameter has a rest element', options: null },
        { name: 'plain', unread: 'its first parameter is not destructured', options: null },
        { name: 'dynamic', unread: notLiterals, options: null },
        { name: 'named', uses: [], options: { title: notLiteral } },
        { name: 'quoted', uses: ['kettle'], options: null },
        { name: 'spreadArgs', unread: 'its first parameter is not destructured', options: null },
        { name: 'cast', uses: ['cup'], options: { scope: 'worker' } },
        { name: 'spreadOptions', unread: notLiterals, options: null },
        { name: 'timed', uses: [], options: { scope: 'worker', timeout: notLiteral } },
        { name: 'constant', uses: [], options: { scope: 'worker' } },
      ],
    });
  });

  test('reads the fixtures of test.use', () => {
    expect(readFixtures(at('use({'))).toEqual({
      fixtures: [{ name: 'cup', uses: ['cup', 'lid'], options: null }],
    });
  });

  test('reports fixtures that are no object literal, a site without a call and an unreadable file', () => {
    expect(readFixtures(at('extend(fixtures'))).toEqual({
      unread: 'its fixtures are no object literal',
    });
    expect(readFixtures({ file, line: 1, column: 1 })).toEqual({
      unread: expect.stringMatching(/^no call at /) as unknown,
    });
    expect(readFixtures({ file: `${file}.missing`, line: 1, column: 1 })).toEqual({
      unread: expect.stringMatching(/^cannot read /) as unknown,
    });
  });
});

describe('readUses', () => {
  test('reads what the function a hook or test takes destructures, and what the call is', () => {
    expect(readUses(at('beforeEach'))).toEqual({ callee: 'beforeEach', uses: ['cup'] });
    expect(readUses(at('afterEach'))).toEqual({ callee: 'afterEach', uses: ['mug'] });
    expect(readUses(at("test('Brewing'"))).toEqual({ callee: 'test', uses: ['page', 'tank'] });
  });

  test('reads a function the file declares by the name the call takes', () => {
    expect(readUses(at("test('By name'"))).toEqual({ callee: 'test', uses: ['saucer'] });
  });

  test('cannot read a function declared elsewhere, nor a call without one, nor no call', () => {
    expect(readUses(at("test('Imported'"))).toEqual({ callee: 'test', unread: notDeclared });
    expect(readUses(at("test('No function'"))).toEqual({ callee: 'test', unread: notDeclared });
    expect(readUses({ file, line: 1, column: 1 })).toEqual({
      callee: null,
      unread: expect.stringMatching(/^no call at /) as unknown,
    });
  });
});
