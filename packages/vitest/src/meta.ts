import type { CapturedCase, ScenarioMeta } from '@given-js/core';

/** What the runner writes after each attempt; a retry replaces the attempt before it. */
export interface GivenResult {
  recorded: CapturedCase | null;
  bodyStarted: boolean;
  errorsBeforeTeardown: number;
  errorsInTeardown: number;
  row: CaseRow | null;
}

export interface CaseRow {
  /** Each row value printed, a Boolean kept as one: the parameter table's cells. */
  cells: Record<string, string | boolean>;
  customId: string | null;
  /** The case's position among its test.for's cases. */
  index: number;
}

declare module 'vitest' {
  interface TaskMeta {
    given?: ScenarioMeta;
    givenResult?: GivenResult;
  }
}
