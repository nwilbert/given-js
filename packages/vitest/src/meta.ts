import type { CapturedCase, CaseRow, ScenarioMeta, WorkerGlossary } from '@given-js/core/adapter';

/**
 * Where the reporter provides each run's glossary and the runner injects it. Vitest's
 * ProvidedContext is not extended with it, so a suite's own inject() never offers it.
 */
export const GLOSSARY_KEY = 'givenGlossary';

/** Where the reporter provides each run's route for images, the same way. */
export const IMAGES_KEY = 'givenImages';

/** How workers hand over images: staged in `dir`, in the test's metadata, or not at all. */
export type ImageRoute = { dir: string } | 'metadata' | null;

interface Provided {
  [GLOSSARY_KEY]: WorkerGlossary | null;
  [IMAGES_KEY]: ImageRoute;
}

/** Vitest's `provide` and `inject`, typed for the keys ProvidedContext does not declare. */
export type Provide = <K extends keyof Provided>(key: K, value: Provided[K]) => void;
export type Inject = <K extends keyof Provided>(key: K) => Provided[K] | undefined;

/** What the runner writes after each attempt; a retry replaces the attempt before it. */
export interface GivenResult {
  recorded: CapturedCase | null;
  /** The test function's own outcome, with the fixtures Vitest sets up as part of calling it. */
  body: 'unstarted' | 'passed' | 'failed';
  row: CaseRow | null;
  /** What Given.js refused in any attempt: the run fails though a test.fails passes with it. */
  refusals: string[];
  /** The images `recorded` names, in base64 by hash, where no staged file does. */
  images?: Record<string, string>;
}

declare module 'vitest' {
  interface TaskMeta {
    given?: ScenarioMeta;
    givenResult?: GivenResult;
  }
}
