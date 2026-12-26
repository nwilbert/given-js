import {
  Given as coreGiven,
  Then as coreThen,
  type ThenChain,
  When as coreWhen,
} from '@given-js/core';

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
  type ThenChain,
} from '@given-js/core';
export { test } from './fixture.ts';
export { scenario, type ScenarioDetails, type ScenarioOptions } from './scenario.ts';

/** A step tag whose helpers run inside a step of Playwright's, and so return a promise. */
export interface StepTag<R> {
  (strings: TemplateStringsArray, ...values: unknown[]): R;
  (text: string): R;
  helper<A extends unknown[], T>(
    text: string,
    fn: (...args: A) => T,
  ): (...args: A) => Promise<Awaited<T>>;
}

export const Given = coreGiven as unknown as StepTag<void>;
export const When = coreWhen as unknown as StepTag<ThenChain>;
export const Then = coreThen as unknown as StepTag<void>;
