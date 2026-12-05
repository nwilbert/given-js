import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';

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
