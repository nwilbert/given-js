import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { inside, relPath } from '../src/report/identity.ts';

// A link stands in for any second spelling of a directory: a Windows 8.3 short name, a
// junction, or macOS's /var for /private/var.
const base = mkdtempSync(join(tmpdir(), 'given-identity-'));
const real = join(base, 'project');
const alias = join(base, 'alias');
mkdirSync(join(real, 'tests'), { recursive: true });
writeFileSync(join(real, 'tests', 'coffee.test.ts'), '');
symlinkSync(real, alias, 'junction');

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('relPath', () => {
  test('is POSIX', () => {
    expect(relPath(real, join(real, 'tests', 'coffee.test.ts'))).toBe('tests/coffee.test.ts');
  });

  test('reads a root and a file spelled differently as the same place', () => {
    expect(relPath(alias, join(real, 'tests', 'coffee.test.ts'))).toBe('tests/coffee.test.ts');
    expect(relPath(real, join(alias, 'tests', 'coffee.test.ts'))).toBe('tests/coffee.test.ts');
  });

  test('canonicalizes a file that does not exist through its nearest existing directory', () => {
    expect(relPath(real, join(alias, 'tests', 'gone', 'old.test.ts'))).toBe(
      'tests/gone/old.test.ts',
    );
  });
});

describe('inside', () => {
  test('is the relative path of a file under the root, however either is spelled', () => {
    expect(inside(alias, join(real, 'tests', 'coffee.test.ts'))).toBe('tests/coffee.test.ts');
  });

  test('is null for a file outside the root', () => {
    expect(inside(join(real, 'tests'), join(real, 'package.json'))).toBeNull();
    expect(inside(join(real, 'tests'), join(base, 'tests-other', 'x.ts'))).toBeNull();
  });
});
