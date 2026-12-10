import type { CapturedCase, CaseRow, ScenarioMeta, WorkerGlossary } from '@given-js/core';

/**
 * Where the reporter provides each run's glossary and the runner injects it. Vitest's
 * ProvidedContext is not extended with it, so a suite's own inject() never offers it.
 */
export const GLOSSARY_KEY = 'givenGlossary';

/** Vitest's `provide` and `inject`, typed for a key ProvidedContext does not declare. */
export type ProvideGlossary = (key: typeof GLOSSARY_KEY, value: WorkerGlossary | null) => void;
export type InjectGlossary = (key: typeof GLOSSARY_KEY) => WorkerGlossary | null | undefined;

/** What `scenario(…)` says of its test. */
export interface GivenMeta extends ScenarioMeta {
  /** The first row's keys, whose order the cells of every case take. */
  rowKeys: string[] | null;
}

/** What the runner writes after each attempt; a retry replaces the attempt before it. */
export interface GivenResult {
  recorded: CapturedCase | null;
  bodyStarted: boolean;
  errorsBeforeTeardown: number;
  row: CaseRow | null;
  /** What Given.js refused in any attempt: the run fails though a test.fails passes with it. */
  refusals: string[];
}

declare module 'vitest' {
  interface TaskMeta {
    given?: GivenMeta;
    givenResult?: GivenResult;
  }
}
