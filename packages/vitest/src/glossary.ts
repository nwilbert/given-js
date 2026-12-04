import { resolve } from 'node:path';
import {
  GivenError,
  type GlossaryOptions,
  type ModuleSync,
  syncGlossaryModule,
} from '@given-js/core';

export interface CodeGlossaryOptions {
  /** The module that exports the suite's `glossary()`. */
  module: string;
}

/** The plugin's `glossary` option: a Markdown file, or a module that declares the glossary in code. */
export type GlossaryOption = GlossaryOptions | CodeGlossaryOptions;

// What the generated module imports its handles from: the package a suite installs, since pnpm's
// strict node_modules does not let it resolve @given-js/core.
const IMPORT_FROM = '@given-js/vitest';

/** Writes or checks the module `options.generate` names, relative to `root`. */
export function syncModule(
  options: GlossaryOptions,
  root: string,
  mode: 'write' | 'check',
): ModuleSync {
  return syncGlossaryModule(options, root, IMPORT_FROM, mode);
}

/** Refuses a glossary option that names both a Markdown file and a code module. */
export function checkGlossary(glossary: GlossaryOption | undefined): void {
  if (isCodeGlossary(glossary) && 'file' in glossary) {
    throw new GivenError(
      'Given.js: given({ glossary }) takes a Markdown file or a code module, not both.',
    );
  }
}

/** Whether `glossary` is declared in code; a `module` left undefined is none. */
export function isCodeGlossary(
  glossary: GlossaryOption | undefined,
): glossary is CodeGlossaryOptions {
  // A config may set `module` conditionally, leaving the key with undefined, which types miss.
  return (glossary as { module?: unknown } | undefined)?.module !== undefined;
}

/** `glossary` with its file or module resolved against `root`. */
export function resolvedGlossary(
  glossary: GlossaryOption | undefined,
  root: string,
): GlossaryOption | undefined {
  if (!glossary) return undefined;
  return isCodeGlossary(glossary)
    ? { module: resolve(root, glossary.module) }
    : { ...glossary, file: resolve(root, glossary.file) };
}
