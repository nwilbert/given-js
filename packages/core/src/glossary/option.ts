// The `glossary` option every adapter takes: a Markdown file, or a module that declares it in code.
import { resolve } from 'node:path';
import { GivenError, messageOf } from '../errors.ts';
import { relPath } from '../paths.ts';
import type { Glossary } from '../schema.ts';
import type { WorkerGlossary } from '../settings.ts';
import { codeGlossary } from './code.ts';
import { type GlossaryOptions, readWorkerGlossary } from './read.ts';

export interface CodeGlossaryOptions {
  /** The module that exports the suite's `glossary()`. */
  module: string;
}

export type GlossaryOption = GlossaryOptions | CodeGlossaryOptions;

/** Refuses a glossary option that names both a Markdown file and a code module. */
export function checkGlossary(glossary: GlossaryOption | undefined): void {
  if (isCodeGlossary(glossary) && 'file' in glossary) {
    throw new GivenError('the glossary option takes a Markdown file or a code module, not both.');
  }
}

/** Whether `glossary` is declared in code; a `module` left undefined is none. */
export function isCodeGlossary(
  glossary: GlossaryOption | undefined,
): glossary is CodeGlossaryOptions {
  // A config may set `module` conditionally, leaving the key with undefined, which types miss.
  return (glossary as { module?: unknown } | undefined)?.module !== undefined;
}

/** Whether `glossary` generates a module of term handles, which a run and `given glossary` write. */
export function generatesModule(
  glossary: GlossaryOption | undefined,
): glossary is GlossaryOptions & { generate: string } {
  return !isCodeGlossary(glossary) && Boolean(glossary?.generate);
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

/**
 * The glossary a resolved option names: its Markdown file, `read` being the one the run already
 * read, or the module `importModule` loads, as the adapter's runner loads a test file.
 */
export async function loadGlossary(
  option: GlossaryOption | undefined,
  root: string,
  importModule: (path: string) => Promise<Record<string, unknown>>,
  read: WorkerGlossary | null = null,
): Promise<Glossary | null> {
  if (!option) return null;
  if (!isCodeGlossary(option)) {
    const worker = read ?? readWorkerGlossary(option, root);
    if ('unreadable' in worker) throw new GivenError(worker.unreadable);
    return worker.glossary;
  }
  const shown = relPath(root, option.module);
  let exports: Record<string, unknown>;
  try {
    exports = await importModule(option.module);
  } catch (error) {
    // A declaration the module's copy of Core refused speaks for itself.
    if (error instanceof GivenError) throw error;
    throw new GivenError(`cannot load the glossary module ${shown}: ${messageOf(error)}`);
  }
  return codeGlossary(exports, shown, root);
}
