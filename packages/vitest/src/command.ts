// What `npx given glossary` reads from a Vitest config, through Vitest's own config resolution.
import { resolve } from 'node:path';
import { type ConfigLoader, GivenError, type GlossaryConfig } from '@given-js/core';
import { resolveConfig } from 'vitest/node';
import type { GivenOptions } from './reporter.ts';

/** The given() plugin's glossary option, relative to the root the config sets. */
export async function readGlossaryConfig(
  file: string | undefined,
  configLoader: ConfigLoader | undefined,
): Promise<GlossaryConfig> {
  // No root: one the config sets applies, as under `vitest` without --root.
  const config = await resolveConfig({
    ...(file ? { config: resolve(file) } : {}),
    ...(configLoader ? { configLoader } : {}),
  });
  const plugin = config.plugins.find((p) => p.name === 'given-js');
  if (!plugin) throw new GivenError('the Vitest config has no given() plugin.');
  const { options } = plugin.api as { options: GivenOptions };
  return { glossary: options.glossary, root: config.root };
}
