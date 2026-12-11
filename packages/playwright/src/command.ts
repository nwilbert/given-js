// What `npx given glossary` reads from a Playwright config. Playwright has no public way to load
// one, so Node imports it, a TypeScript config through Node's type stripping.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GivenError, type GlossaryConfig, messageOf, relPath } from '@given-js/core';
import type { GivenOptions } from './reporter.ts';

const REPORTER = '@given-js/playwright/reporter';
// The files Playwright looks for without --config, in its order.
const CONFIGS = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs'].map((ext) => `playwright.config.${ext}`);

/** The reporter's glossary option, relative to the config's directory, as the reporter reads it. */
export async function readGlossaryConfig(file: string | undefined): Promise<GlossaryConfig> {
  const cwd = process.cwd();
  const path = file ? resolve(file) : configIn(cwd);
  let config: unknown;
  try {
    ({ default: config } = (await import(pathToFileURL(path).href)) as { default: unknown });
  } catch (error) {
    throw new GivenError(
      `cannot load the Playwright config ${relPath(cwd, path)}: ${messageOf(error)}`,
    );
  }
  const entry = reportersOf(config).find(([name]) => name === REPORTER);
  if (!entry) throw new GivenError(`the Playwright config has no ${REPORTER} among its reporters.`);
  return { glossary: entry[1]?.glossary, root: dirname(path) };
}

function configIn(cwd: string): string {
  const path = CONFIGS.map((name) => join(cwd, name)).find((candidate) => existsSync(candidate));
  if (!path) throw new GivenError('found no playwright.config here; name one with --config.');
  return path;
}

/** The config's reporters, each with its options: a single name has none. */
function reportersOf(config: unknown): [string, GivenOptions | undefined][] {
  const reporter = (config as { reporter?: unknown } | null | undefined)?.reporter;
  if (typeof reporter === 'string') return [[reporter, undefined]];
  return Array.isArray(reporter) ? (reporter as [string, GivenOptions | undefined][]) : [];
}
