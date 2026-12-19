// What a worker's steps take from the adapter's options. The adapter sets them in each worker before
// its tests run, however it carries them there, so Core reads no adapter's transport.
import { GivenError } from './errors.ts';
import type { CallSite } from './capture.ts';
import type { Glossary, Phase } from './schema.ts';
import { shared } from './shared.ts';

/** The glossary term refs are checked against, read once per run by the adapter, or why it could not be. */
export type WorkerGlossary = { file: string } & ({ glossary: Glossary } | { unreadable: string });

/** Shows each step among the runner's own, where it has steps, as it is recorded. */
export interface StepMirror {
  /** A step line opened, `title` being its phase and text. */
  line(phase: Phase, title: string, site: CallSite | null): void;
  /** A helper was called: runs `fn` inside the runner's step. */
  helper<T>(phase: Phase, title: string, site: CallSite | null, fn: () => T): Promise<Awaited<T>>;
}

export interface WorkerSettings {
  /** The locale `fmt`'s Intl options use; `en-US` by default. */
  locale?: string;
  glossary?: WorkerGlossary | null;
  /** Keep each step's call site, for the narration lint. */
  sites?: boolean;
  /** With one, a helper returns a promise whatever its function returns. */
  mirror?: StepMirror | null;
}

/** Replaces the worker's settings; whatever `settings` leaves out takes its default. */
export function configure(settings: WorkerSettings): void {
  const s = state();
  s.locale = settings.locale ?? DEFAULTS.locale;
  s.glossary = settings.glossary ?? DEFAULTS.glossary;
  s.mirror = settings.mirror ?? DEFAULTS.mirror;
  s.sites = settings.sites ?? DEFAULTS.sites;
}

export function workerLocale(): string {
  return state().locale;
}

export function workerGlossary(): { file: string; glossary: Glossary } | null {
  const configured = state().glossary;
  if (configured && 'unreadable' in configured) throw new GivenError(configured.unreadable);
  return configured;
}

export function keepsSites(): boolean {
  return state().sites;
}

export function stepMirror(): StepMirror | null {
  return state().mirror;
}

interface State {
  locale: string;
  glossary: WorkerGlossary | null;
  mirror: StepMirror | null;
  sites: boolean;
}

const DEFAULTS: Readonly<State> = { locale: 'en-US', glossary: null, mirror: null, sites: false };

function state(): State {
  return shared('given-js.settings', () => ({ ...DEFAULTS }));
}
