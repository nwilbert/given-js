import type { CapturedCase, CaseRow, ScenarioMeta } from '@given-js/core';

/** What the runner writes after each attempt; a retry replaces the attempt before it. */
export interface GivenResult {
  recorded: CapturedCase | null;
  bodyStarted: boolean;
  errorsBeforeTeardown: number;
  errorsInTeardown: number;
  row: CaseRow | null;
}

declare module 'vitest' {
  interface TaskMeta {
    given?: ScenarioMeta;
    givenResult?: GivenResult;
  }
}
