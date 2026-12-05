import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import type { ScenarioResult } from './build.ts';

/**
 * `file` relative to `root`, POSIX. Both are canonicalized first: a runner hands over paths spelled
 * in different ways, such as a Windows 8.3 short name for the root and the long one for a file.
 */
export function relPath(root: string, file: string): string {
  return posix(relative(canonical(root), canonical(file)));
}

/** `file` relative to `root` when it lies inside `root`, else null. */
export function inside(root: string, file: string): string | null {
  const rel = relPath(root, file);
  return rel === '..' || rel.startsWith('../') || isAbsolute(rel) ? null : rel;
}

export function posix(path: string): string {
  return path.replaceAll('\\', '/');
}

/** Each report canonicalizes afresh: in watch mode a path can come to exist, or to be a link. */
export function forgetPaths(): void {
  canonicalPaths.clear();
}

/** The file's directory segments, the file name, then each `describe` title. */
export function suiteOf(relpath: string, describes: string[]): [string, ...string[]] {
  const [first = relpath, ...rest] = relpath.split('/');
  return [first, ...rest, ...describes];
}

/** What tells one scenario(…) from another across the run: a scenarioId is unique per file only. */
export function scenarioKey(result: ScenarioResult): string {
  return `${result.file}\0${result.meta.scenarioId}`;
}

export function joinName(relpath: string, describes: string[], title: string): string {
  return [relpath, ...describes, title].join(' > ');
}

/** The file name without its test suffix and extension, and the folded title. */
export function slugName(relpath: string, title: string): string {
  const file = basename(relpath)
    .replace(/\.(test|spec)\.[cm]?[jt]sx?$/, '')
    .replace(/\.[cm]?[jt]sx?$/, '');
  return `${file}/${foldTitle(title) || 'scenario'}`;
}

export function slugParents(relpath: string): string[] {
  return relpath.split('/').slice(0, -1);
}

const canonicalPaths = new Map<string, string>();

/** The real path; a path that does not exist keeps its tail under its nearest existing directory. */
function canonical(path: string): string {
  let real = canonicalPaths.get(path);
  if (real === undefined) {
    try {
      real = realpathSync.native(path);
    } catch {
      const parent = dirname(path);
      real = parent === path ? path : join(canonical(parent), basename(path));
    }
    canonicalPaths.set(path, real);
  }
  return real;
}

/** Lowercase words joined by `-`, keeping letters and digits of every script. */
function foldTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}
