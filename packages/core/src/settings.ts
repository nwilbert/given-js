// What a worker's steps take from the adapter's options. The adapter sets them in each worker before
// its tests run, however it carries them there, so Core reads no adapter's transport.
import { GivenError } from './errors.ts';
import { type GlossaryOptions, readGlossary } from './glossary/read.ts';
import type { Glossary } from './schema.ts';
import { shared } from './shared.ts';

/** The glossary term refs are checked against, read once per run by the adapter, or why it could not be. */
export type WorkerGlossary = { file: string } & ({ glossary: Glossary } | { unreadable: string });

export interface WorkerSettings {
  /** The locale `fmt`'s Intl options use; `en-US` by default. */
  locale?: string;
  glossary?: WorkerGlossary | null;
}

/** Replaces the worker's settings; whatever `settings` leaves out takes its default. */
export function configure(settings: WorkerSettings): void {
  const s = state();
  s.locale = settings.locale ?? 'en-US';
  s.glossary = settings.glossary ?? null;
}

/**
 * Reads the glossary for the workers. A refusal is kept, not thrown: it fails the steps that name
 * a term, as reading the glossary in each worker would.
 */
export function readWorkerGlossary(options: GlossaryOptions, root: string): WorkerGlossary {
  try {
    return { file: options.file, glossary: readGlossary(options, root) };
  } catch (error) {
    if (!(error instanceof GivenError)) throw error;
    return { file: options.file, unreadable: error.message };
  }
}

export function workerLocale(): string {
  return state().locale;
}

export function workerGlossary(): { file: string; glossary: Glossary } | null {
  const configured = state().glossary;
  if (configured && 'unreadable' in configured) throw new GivenError(configured.unreadable);
  return configured;
}

interface State {
  locale: string;
  glossary: WorkerGlossary | null;
}

function state(): State {
  return shared('given-js.settings', () => ({ locale: 'en-US', glossary: null }));
}
