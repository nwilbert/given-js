import type { CapturedCase, CaseRow, ScenarioMeta } from '@given-js/core';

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
