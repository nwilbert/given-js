import { Given as coreGiven, Then as coreThen, When as coreWhen } from '@given-js/core';

export {
  attach,
  fmt,
  glossary,
  literal,
  named,
  term,
  type CodeGlossary,
  type Declare,
  type Format,
  type Formatted,
  type GlossarySection,
  type ImageType,
  type Literal,
  type TermHandle,
  type TermOptions,
  type TermRef,
} from '@given-js/core';
export { test } from './fixture.ts';
export { scenario, type ScenarioDetails, type ScenarioOptions } from './scenario.ts';

/** A step tag whose helpers run inside a step of Playwright's, and so return a promise. */
export interface StepTag {
  (strings: TemplateStringsArray, ...values: unknown[]): void;
  (text: string): void;
  helper<A extends unknown[], T>(
    text: string,
    fn: (...args: A) => T,
  ): (...args: A) => Promise<Awaited<T>>;
}

export const Given = coreGiven as unknown as StepTag;
export const When = coreWhen as unknown as StepTag;
export const Then = coreThen as unknown as StepTag;
