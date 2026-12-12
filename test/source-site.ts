import { readFileSync } from 'node:fs';

/** The call site V8 would report for the first occurrence of `needle` in `file`. */
export function siteIn(
  file: string,
  needle: string,
): { file: string; line: number; column: number } {
  const text = readFileSync(file, 'utf8');
  const offset = text.indexOf(needle);
  if (offset < 0) throw new Error(`no ${needle} in ${file}`);
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  return { file, line, column: offset - before.lastIndexOf('\n') };
}
