// What `npx given glossary` reads from a Playwright config. Playwright has no public way to find or
// load one, so this looks for the files it would, and Node imports the config, a TypeScript one
// through Node's type stripping.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  GivenError,
  type GlossaryConfig,
  messageOf,
  relPath,
  type WithoutGiven,
} from '@given-js/core/adapter';
import type { GivenOptions } from './reporter.ts';

const REPORTER = '@given-js/playwright/reporter';
// The files Playwright looks for without --config, in its order.
const CONFIGS = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'].map((ext) => `playwright.config.${ext}`);

export const runner = 'Playwright';

export const options: Readonly<Record<string, readonly string[]>> = {};

/** The reporter's glossary option, relative to the config's directory, as the reporter reads it. */
export async function readGlossaryConfig(
  file: string | undefined,
): Promise<GlossaryConfig | WithoutGiven | null> {
  const cwd = process.cwd();
  const path = file ?? CONFIGS.map((name) => join(cwd, name)).find((p) => existsSync(p));
  if (!path) return null;
  let config: unknown;
  try {
    ({ default: config } = (await import(pathToFileURL(path).href)) as { default: unknown });
  } catch (error) {
    throw new GivenError(
      `cannot load the Playwright config ${relPath(cwd, path)}: ${messageOf(error)}`,
    );
  }
  const entry = reportersOf(config).find(([name]) => name === REPORTER);
  if (!entry)
    return { withoutGiven: `the Playwright config has no ${REPORTER} among its reporters.` };
  return { glossary: entry[1]?.glossary, root: dirname(path) };
}

/** The config's reporters, each with its options: a single name has none. */
function reportersOf(config: unknown): [string, GivenOptions | undefined][] {
  const reporter = (config as { reporter?: unknown } | null | undefined)?.reporter;
  if (typeof reporter === 'string') return [[reporter, undefined]];
  return Array.isArray(reporter) ? (reporter as [string, GivenOptions | undefined][]) : [];
}
