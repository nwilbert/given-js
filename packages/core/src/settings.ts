// What a worker's steps take from the adapter's options. The adapter sets them in each worker before
// its tests run, however it carries them there, so Core reads no adapter's transport.
import { type GlossaryOptions, readGlossary } from './glossary/read.ts';
import type { Glossary } from './schema.ts';
import { shared } from './shared.ts';

export interface WorkerSettings {
  /** The locale `fmt`'s Intl options use; `en-US` by default. */
  locale?: string;
  /** The glossary term refs are checked against, its file absolute. */
  glossary?: GlossaryOptions | null;
}

/** Replaces the worker's settings; whatever `settings` leaves out takes its default. */
export function configure(settings: WorkerSettings): void {
  const s = state();
  s.locale = settings.locale ?? 'en-US';
  s.glossary = settings.glossary ?? null;
}

export function workerLocale(): string {
  return state().locale;
}

/** The configured glossary, read on first use. */
export function workerGlossary(): { file: string; glossary: Glossary } | null {
  const s = state();
  if (!s.glossary) return null;
  if (s.read?.options !== s.glossary) {
    s.read = { options: s.glossary, glossary: readGlossary(s.glossary, process.cwd()) };
  }
  return { file: s.glossary.file, glossary: s.read.glossary };
}

interface State {
  locale: string;
  glossary: GlossaryOptions | null;
  read: { options: GlossaryOptions; glossary: Glossary } | null;
}

function state(): State {
  return shared('given-js.settings', () => ({ locale: 'en-US', glossary: null, read: null }));
}
