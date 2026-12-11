import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { checkSkills, installSkills } from '../src/command/skills.ts';

function temp(): string {
  return mkdtempSync(join(tmpdir(), 'given-skills-'));
}

function write(root: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

/** A directory a link may point at, holding files of its own. */
function victim(): string {
  const dir = temp();
  write(dir, { 'keep.md': 'mine', 'nested/keep.md': 'mine too' });
  return dir;
}

/** A link to a directory: a junction on Windows, which needs no privilege there. */
function link(target: string, path: string): void {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path, 'junction');
}

/** Whether this system lets a process link to a file: Windows needs developer mode for it. */
function fileLinks(): boolean {
  const dir = temp();
  writeFileSync(join(dir, 'target'), '');
  try {
    symlinkSync(join(dir, 'target'), join(dir, 'link'), 'file');
    return true;
  } catch {
    return false;
  }
}

/** Two bundled skills, one with a reference; its SKILL.md ends in CRLF. */
function bundled(): string {
  const source = temp();
  write(source, {
    'alpha/SKILL.md': 'alpha\r\n',
    'alpha/references/x.md': 'x',
    'beta/SKILL.md': 'beta',
  });
  return source;
}

describe('installSkills', () => {
  test('writes every bundled file, creating directories', () => {
    const dest = join(temp(), 'skills');
    expect(installSkills(bundled(), dest)).toEqual([
      `wrote ${join(dest, 'alpha', 'SKILL.md')}`,
      `wrote ${join(dest, 'alpha', 'references', 'x.md')}`,
      `wrote ${join(dest, 'beta', 'SKILL.md')}`,
    ]);
    expect(readFileSync(join(dest, 'beta', 'SKILL.md'), 'utf8')).toBe('beta');
  });

  test('overwrites a changed file and copies bytes unchanged', () => {
    const dest = temp();
    write(dest, { 'alpha/SKILL.md': 'edited' });
    installSkills(bundled(), dest);
    expect(readFileSync(join(dest, 'alpha', 'SKILL.md'), 'utf8')).toBe('alpha\r\n');
  });

  test('removes a stale file and an emptied directory inside a bundled skill', () => {
    const dest = temp();
    write(dest, { 'alpha/old.md': 'old', 'alpha/gone/y.md': 'y' });
    const lines = installSkills(bundled(), dest);
    expect(lines.slice(0, 3)).toEqual([
      `removed stale ${join(dest, 'alpha', 'gone', 'y.md')}`,
      `removed stale ${join(dest, 'alpha', 'old.md')}`,
      `removed stale directory ${join(dest, 'alpha', 'gone')}`,
    ]);
    expect(existsSync(join(dest, 'alpha', 'gone'))).toBe(false);
  });

  test('replaces a stale file where a directory now goes, and the reverse', () => {
    const dest = temp();
    write(dest, { 'alpha/references': 'once a file', 'beta/SKILL.md/old.md': 'once a directory' });
    installSkills(bundled(), dest);
    expect(readFileSync(join(dest, 'alpha', 'references', 'x.md'), 'utf8')).toBe('x');
    expect(readFileSync(join(dest, 'beta', 'SKILL.md'), 'utf8')).toBe('beta');
  });

  test('leaves a sibling skill directory alone', () => {
    const dest = temp();
    write(dest, { 'other/SKILL.md': 'mine' });
    const lines = installSkills(bundled(), dest);
    expect(lines.some((line) => line.includes('other'))).toBe(false);
    expect(readFileSync(join(dest, 'other', 'SKILL.md'), 'utf8')).toBe('mine');
  });

  // A cloned repository can hold such a link, pointing out of the project.
  test('removes a link where a skill directory goes, never deleting what it points at', () => {
    const dest = temp();
    const outside = victim();
    link(outside, join(dest, 'alpha'));
    const lines = installSkills(bundled(), dest);
    expect(lines[0]).toBe(`removed stale ${join(dest, 'alpha')}`);
    expect(readFileSync(join(outside, 'keep.md'), 'utf8')).toBe('mine');
    expect(readFileSync(join(outside, 'nested', 'keep.md'), 'utf8')).toBe('mine too');
    expect(existsSync(join(outside, 'SKILL.md'))).toBe(false);
    expect(lstatSync(join(dest, 'alpha')).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(dest, 'alpha', 'SKILL.md'), 'utf8')).toBe('alpha\r\n');
  });

  test('removes a link where a bundled file goes, leaving what it points at', () => {
    const dest = temp();
    const outside = victim();
    link(outside, join(dest, 'beta', 'SKILL.md'));
    expect(installSkills(bundled(), dest)[0]).toBe(
      `removed stale ${join(dest, 'beta', 'SKILL.md')}`,
    );
    expect(readFileSync(join(outside, 'keep.md'), 'utf8')).toBe('mine');
    expect(readFileSync(join(dest, 'beta', 'SKILL.md'), 'utf8')).toBe('beta');
  });

  test.runIf(fileLinks())('writes no bundled file through a link to a file', () => {
    const dest = temp();
    const outside = join(victim(), 'keep.md');
    mkdirSync(join(dest, 'beta'), { recursive: true });
    symlinkSync(outside, join(dest, 'beta', 'SKILL.md'), 'file');
    installSkills(bundled(), dest);
    expect(readFileSync(outside, 'utf8')).toBe('mine');
    expect(readFileSync(join(dest, 'beta', 'SKILL.md'), 'utf8')).toBe('beta');
  });

  test('shows each path as the caller asks', () => {
    const dest = temp();
    expect(installSkills(bundled(), dest, (path) => `<${path.slice(dest.length + 1)}>`)[0]).toBe(
      `wrote <${join('alpha', 'SKILL.md')}>`,
    );
  });
});

describe('checkSkills', () => {
  test('reports missing, differing and stale files and writes nothing', () => {
    const dest = temp();
    write(dest, { 'alpha/SKILL.md': 'edited', 'alpha/old.md': 'old', 'alpha/gone/.keep': '' });
    expect(checkSkills(bundled(), dest)).toEqual([
      `differs: ${join(dest, 'alpha', 'SKILL.md')}`,
      `missing: ${join(dest, 'alpha', 'references', 'x.md')}`,
      `missing: ${join(dest, 'beta', 'SKILL.md')}`,
      `stale: ${join(dest, 'alpha', 'gone', '.keep')}`,
      `stale: ${join(dest, 'alpha', 'old.md')}`,
      `stale: ${join(dest, 'alpha', 'gone')} (directory)`,
    ]);
    expect(readFileSync(join(dest, 'alpha', 'SKILL.md'), 'utf8')).toBe('edited');
  });

  test('reports a link where a skill directory goes as stale', () => {
    const source = bundled();
    const mirror = temp();
    installSkills(source, mirror);
    const dest = temp();
    link(join(mirror, 'alpha'), join(dest, 'alpha'));
    expect(checkSkills(source, dest)).toEqual([
      `missing: ${join(dest, 'beta', 'SKILL.md')}`,
      `stale: ${join(dest, 'alpha')}`,
    ]);
  });

  test('finds nothing in a mirrored tree', () => {
    const source = bundled();
    const dest = temp();
    installSkills(source, dest);
    expect(checkSkills(source, dest)).toEqual([]);
  });
});
