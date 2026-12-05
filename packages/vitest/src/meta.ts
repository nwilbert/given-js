import type { CapturedCase, CaseRow, ScenarioMeta, WorkerGlossary } from '@given-js/core';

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
  /** What the reporter reads once per run in the main process; unset without the reporter. */
  interface ProvidedContext {
    givenGlossary?: WorkerGlossary | null;
  }
}
