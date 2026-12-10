import { basename } from 'node:path';

/** The file's directory segments, the file name, then each `describe` title. */
export function suiteOf(relpath: string, describes: string[]): [string, ...string[]] {
  const [first = relpath, ...rest] = relpath.split('/');
  return [first, ...rest, ...describes];
}

export function joinName(
  relpath: string,
  describes: string[],
  title: string,
  separator: string,
): string {
  return [relpath, ...describes, title].join(separator);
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

/** Lowercase words joined by `-`, keeping letters and digits of every script. */
function foldTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}
