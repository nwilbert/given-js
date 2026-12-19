import type { CapturedCase, CaseRow, ScenarioMeta, WorkerGlossary } from '@given-js/core/adapter';

/**
 * Where the reporter provides each run's glossary and the runner injects it. Vitest's
 * ProvidedContext is not extended with it, so a suite's own inject() never offers it.
 */
export const GLOSSARY_KEY = 'givenGlossary';

/** Vitest's `provide` and `inject`, typed for a key ProvidedContext does not declare. */
export type ProvideGlossary = (key: typeof GLOSSARY_KEY, value: WorkerGlossary | null) => void;
export type InjectGlossary = (key: typeof GLOSSARY_KEY) => WorkerGlossary | null | undefined;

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
    given?: ScenarioMeta;
    givenResult?: GivenResult;
  }
}
