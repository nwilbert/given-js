// What `npx given glossary` reads from a Vitest config, through Vitest's own config resolution.
import type { GlossaryConfig, WithoutGiven } from '@given-js/core/adapter';
import type { GivenOptions } from './reporter.ts';

const CONFIG_LOADERS = ['bundle', 'runner', 'native'] as const;

export const runner = 'Vitest';

// Vitest's own option of that name.
export const options = { configLoader: CONFIG_LOADERS };

/** The given() plugin's glossary option, relative to the root the config sets. */
export async function readGlossaryConfig(
  file: string | undefined,
  { configLoader }: Readonly<Record<string, string>>,
): Promise<GlossaryConfig | WithoutGiven | null> {
  // Imported here, so the bin's other commands never load Vitest.
  const { resolveConfig } = await import('vitest/node');
  // Without `file`, Vitest finds the config as `vitest` would; no root, so one the config sets applies.
  const config = await resolveConfig({
    ...(file ? { config: file } : {}),
    // Core lets through only the values `options` names.
    ...(configLoader ? { configLoader: configLoader as (typeof CONFIG_LOADERS)[number] } : {}),
  });
  if (config.configFile === undefined) return null;
  const plugin = config.plugins.find((p) => p.name === 'given-js');
  if (!plugin) return { withoutGiven: 'the Vitest config has no given() plugin.' };
  const { options } = plugin.api as { options: GivenOptions };
  return { glossary: options.glossary, root: config.root };
}
