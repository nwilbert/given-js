import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { readFixtures, readUses } from '../src/source/fixtures.ts';
import { siteIn } from './source-support.ts';

const file = fileURLToPath(new URL('fixtures/source/fixtures.ts', import.meta.url));
const at = (needle: string) => siteIn(file, needle);
const unread = { unread: expect.any(String) as unknown };

describe('readFixtures', () => {
  test("reads each fixture's name, what its function destructures, and its options", () => {
    expect(readFixtures(at('extend<'))).toEqual({
      fixtures: [
        {
          name: 'tank',
          uses: { uses: ['beans', 'water'] },
          options: { scope: 'worker', auto: false, title: 'Fill the tank' },
        },
        { name: 'cup', uses: { uses: ['tank'] }, options: null },
        {
          name: 'mug',
          uses: { uses: ['cup'] },
          options: { scope: 'test', auto: true, title: null },
        },
        { name: 'lid', uses: { uses: ['cup'] }, options: null },
        { name: 'saucer', uses: { uses: ['cup', 'tank'] }, options: null },
        { name: 'spoon', uses: { uses: [] }, options: null },
        {
          name: 'locale',
          uses: { uses: [] },
          options: { scope: 'test', auto: false, title: null },
        },
        { name: 'kettle', uses: { uses: [] }, options: null },
        { name: 'none', uses: { uses: [] }, options: null },
        { name: 'imported', uses: unread, options: null },
        { name: 'built', uses: unread, options: null },
        { name: 'rest', uses: unread, options: null },
        { name: 'plain', uses: unread, options: null },
        { name: 'dynamic', uses: unread, options: null },
        { name: 'named', uses: unread, options: null },
        { name: 'quoted', uses: { uses: ['kettle'] }, options: null },
        { name: 'spreadArgs', uses: unread, options: null },
        { name: 'scoped', uses: unread, options: null },
        { name: 'automatic', uses: unread, options: null },
        { name: 'spreadOptions', uses: unread, options: null },
      ],
    });
  });

  test('says why it cannot read a fixture', () => {
    const fixtures = readFixtures(at('extend<'));
    const reasons = Object.fromEntries(
      'fixtures' in fixtures
        ? fixtures.fixtures.map(({ name, uses }) => [name, 'unread' in uses ? uses.unread : null])
        : [],
    );
    expect(reasons).toMatchObject({
      imported: 'its function is not declared in its file',
      built: 'its function is not declared in its file',
      rest: 'its first parameter has a rest element',
      plain: 'its first parameter is not destructured',
      dynamic: 'its options are not literals',
      named: 'its options are not literals',
      spreadArgs: 'its first parameter is not destructured',
      scoped: 'its options are not literals',
      automatic: 'its options are not literals',
      spreadOptions: 'its options are not literals',
    });
  });

  test('reads the fixtures of test.use', () => {
    expect(readFixtures(at('use({'))).toEqual({
      fixtures: [{ name: 'cup', uses: { uses: ['cup', 'lid'] }, options: null }],
    });
  });

  test('reports fixtures that are no object literal, a site without a call and an unreadable file', () => {
    expect(readFixtures(at('extend(fixtures'))).toEqual({
      unread: 'its fixtures are no object literal',
    });
    expect(readFixtures({ file, line: 1, column: 1 })).toEqual(unread);
    expect(readFixtures({ file: `${file}.missing`, line: 1, column: 1 })).toEqual(unread);
  });
});

describe('readUses', () => {
  test('reads what the function a hook or test takes destructures, and what the call is', () => {
    expect(readUses(at('beforeEach'))).toEqual({ callee: 'beforeEach', uses: { uses: ['cup'] } });
    expect(readUses(at('afterEach'))).toEqual({ callee: 'afterEach', uses: { uses: ['mug'] } });
    expect(readUses(at("test('Brewing'"))).toEqual({
      callee: 'test',
      uses: { uses: ['page', 'tank'] },
    });
  });

  test('reads a function the file declares by the name the call takes', () => {
    expect(readUses(at("test('By name'"))).toEqual({
      callee: 'test',
      uses: { uses: ['saucer'] },
    });
  });

  test('cannot read a function declared elsewhere, nor a call without one', () => {
    expect(readUses(at("test('Imported'"))).toEqual({ callee: 'test', uses: unread });
    expect(readUses(at("test('No function'"))).toEqual({ callee: 'test', uses: unread });
    expect(readUses({ file, line: 1, column: 1 })).toEqual(unread);
  });
});
