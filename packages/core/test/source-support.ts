import { fileURLToPath } from 'node:url';
import type { CallSite } from '../src/capture.ts';
import { siteIn } from '../../../test/source-site.ts';

export const fixture = fileURLToPath(new URL('fixtures/source/steps.ts', import.meta.url));

/** The call site V8 would report for the first occurrence of `needle` in the source fixture. */
export function siteOf(needle: string): CallSite {
  return siteIn(fixture, needle);
}
