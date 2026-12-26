// `npx given skills install`: mirrors the agent skills the adapters bundle into a project, as
// pytest-given's `skills install` does. Only the bundled skills' directories are read or written.
import {
  type Dirent,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { compare } from '../strings.ts';

/** How a line shows a path: absolute by default, relative to the working directory in the CLI. */
type Show = (path: string) => string;

/**
 * Removes the stale entries and writes every bundled file into `dest`, a line per change: first,
 * so a stale file never stands where a bundled directory goes, nor a directory where a file does.
 */
export function installSkills(source: string, dest: string, show: Show = (p) => p): string[] {
  const bundled = files(source);
  const { stale, staleDirs } = staleEntries(dest, bundled);
  const lines: string[] = [];
  for (const path of stale) {
    unlinkSync(path);
    lines.push(`removed stale ${show(path)}`);
  }
  for (const path of staleDirs) {
    rmdirSync(path);
    lines.push(`removed stale directory ${show(path)}`);
  }
  for (const rel of bundled) {
    const target = join(dest, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(join(source, rel)));
    lines.push(`wrote ${show(target)}`);
  }
  return lines;
}

/** How `dest` differs from the bundled skills, without writing: nothing when in sync. */
export function checkSkills(source: string, dest: string, show: Show = (p) => p): string[] {
  const bundled = files(source);
  const findings: string[] = [];
  for (const rel of bundled) {
    const target = join(dest, rel);
    if (!isFile(target)) findings.push(`missing: ${show(target)}`);
    else if (!readFileSync(target).equals(readFileSync(join(source, rel)))) {
      findings.push(`differs: ${show(target)}`);
    }
  }
  const { stale, staleDirs } = staleEntries(dest, bundled);
  findings.push(...stale.map((path) => `stale: ${show(path)}`));
  findings.push(...staleDirs.map((path) => `stale: ${show(path)} (directory)`));
  return findings;
}

/** Every file under `root`, relative to it, depth first in name order. */
function files(root: string, prefix = ''): string[] {
  return entries(join(root, prefix)).flatMap((entry) => {
    const rel = join(prefix, entry.name);
    return entry.isDirectory() ? files(root, rel) : [rel];
  });
}

/**
 * What no bundled file accounts for under the bundled skills' directories in `dest`: the entries to
 * unlink, then the directories to prune, children first. A link is stale wherever it stands, a
 * skill's directory or a bundled file's path included, so nothing is deleted or written through it.
 */
function staleEntries(dest: string, bundled: string[]): { stale: string[]; staleDirs: string[] } {
  const known = new Set(bundled.map((rel) => join(dest, rel)));
  const needed = new Set(
    bundled.flatMap((rel) => {
      const parts = rel.split(sep);
      return parts.slice(1).map((_, depth) => join(dest, ...parts.slice(0, depth + 1)));
    }),
  );
  const stale: string[] = [];
  const dirs: string[] = [];
  const walk = (dir: string) => {
    for (const entry of entries(dir)) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        dirs.push(path);
        walk(path);
      } else if (entry.isSymbolicLink() || !known.has(path)) stale.push(path);
    }
  };
  for (const skill of new Set(bundled.map((rel) => rel.split(sep)[0] ?? ''))) {
    const path = join(dest, skill);
    const entry = lstatSync(path, { throwIfNoEntry: false });
    if (entry?.isSymbolicLink()) stale.push(path);
    else if (entry?.isDirectory()) walk(path);
  }
  return { stale, staleDirs: dirs.reverse().filter((dir) => !needed.has(dir)) };
}

function entries(dir: string): Dirent[] {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => compare(a.name, b.name));
}

function isFile(path: string): boolean {
  return lstatSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}
