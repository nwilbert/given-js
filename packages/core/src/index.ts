// The authoring API, which each adapter re-exports: a suite reaches Core only through its adapter.
// What the adapters themselves use is the `@given-js/core/adapter` entry point (adapter.ts).
export { attach, Given, Then, When, type StepTag, type ThenChain } from './record/steps.ts';
export type { ImageType } from './schema.ts';
export { cases } from './record/cases.ts';
export { named } from './record/case-row.ts';
export { fmt, literal, type Format, type Formatted, type Literal } from './printer.ts';
export { term, type TermHandle, type TermRef } from './glossary/term.ts';
export {
  glossary,
  type CodeGlossary,
  type Declare,
  type GlossarySection,
  type TermOptions,
} from './glossary/code.ts';
