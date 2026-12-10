import { type GlossaryOptions, type ModuleSync, syncGlossaryModule } from '@given-js/core';

// What the generated module imports its handles from: the package a suite installs, since pnpm's
// strict node_modules does not let it resolve @given-js/core.
const ADAPTER = { importFrom: '@given-js/vitest', refresh: 'run `npx given glossary`' };

/** Writes or checks the module `options.generate` names, relative to `root`. */
export function syncModule(
  options: GlossaryOptions,
  root: string,
  mode: 'write' | 'check',
): ModuleSync {
  return syncGlossaryModule(options, root, ADAPTER, mode);
}
