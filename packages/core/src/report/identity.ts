import { basename, relative } from 'node:path';

/** `file` relative to `root`, POSIX. */
export function relPath(root: string, file: string): string {
  return posix(relative(root, file));
}

export function posix(path: string): string {
  return path.replaceAll('\\', '/');
}

/** The file's directory segments, the file name, then each `describe` title. */
export function suiteOf(relpath: string, describes: string[]): string[] {
  return [...relpath.split('/'), ...describes];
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

/** Lowercase words joined by `-`, keeping letters and digits of every script. */
export function foldTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugParents(relpath: string): string[] {
  return relpath.split('/').slice(0, -1);
}
