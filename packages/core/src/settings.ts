// What a worker's steps take from the adapter's options. The adapter sets them in each worker before
// its tests run, however it carries them there, so Core reads no adapter's transport.
import { GivenError } from './errors.ts';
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
  s.locale = settings.locale ?? DEFAULTS.locale;
  s.glossary = settings.glossary ?? DEFAULTS.glossary;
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

const DEFAULTS: Readonly<State> = { locale: 'en-US', glossary: null };

function state(): State {
  return shared('given-js.settings', () => ({ ...DEFAULTS }));
}
