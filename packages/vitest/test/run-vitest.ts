import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const vitestBin = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);

/**
 * Node's arguments for the Vitest CLI with `args`, Given.js resolving to its sources. Node's own
 * loader reads the config, so it imports the plugin from source, not a stale dist/.
 */
export function vitestCli(...args: string[]): string[] {
  return ['--conditions=@given-js/source', vitestBin, ...args, '--configLoader', 'native'];
}
