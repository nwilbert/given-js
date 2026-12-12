import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CallSite } from '../src/capture.ts';

export const fixture = fileURLToPath(new URL('fixtures/source/steps.ts', import.meta.url));

/** The call site V8 would report for the first occurrence of `needle` in the source fixture. */
export function siteOf(needle: string): CallSite {
  return siteIn(fixture, needle);
}

/** The call site V8 would report for the first occurrence of `needle` in `file`. */
export function siteIn(file: string, needle: string): CallSite {
  const text = readFileSync(file, 'utf8');
  const offset = text.indexOf(needle);
  if (offset < 0) throw new Error(`no ${needle} in ${file}`);
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  return { file, line, column: offset - before.lastIndexOf('\n') };
}
