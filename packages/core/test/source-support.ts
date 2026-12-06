import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CallSite } from '../src/capture.ts';

export const fixture = fileURLToPath(new URL('fixtures/source/steps.ts', import.meta.url));
const text = readFileSync(fixture, 'utf8');

/** The call site V8 would report for the first occurrence of `needle` in the source fixture. */
export function siteOf(needle: string): CallSite {
  const offset = text.indexOf(needle);
  if (offset < 0) throw new Error(`no ${needle} in the fixture`);
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  return { file: fixture, line, column: offset - before.lastIndexOf('\n') };
}
