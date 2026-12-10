// What the adapters use: a suite reaches Core only through its adapter's re-exports.
export type * from './schema.ts';
export type * from './capture.ts';
export { narrationText, scenarioKey } from './capture.ts';
export { fmt, literal, type Format, type Formatted, type Literal } from './printer.ts';
export {
  endBlockSetup,
  enterBody,
  enterTeardown,
  finishBlock,
  finishTest,
  pendTest,
  settleTest,
  startBlock,
  startTest,
  type TestIdentity,
} from './record/recorder.ts';
export {
  configure,
  type StepMirror,
  type WorkerGlossary,
  type WorkerSettings,
} from './settings.ts';
export { attach, Given, Then, When, type StepTag, type ThenChain } from './record/steps.ts';
export {
  caseRow,
  cases,
  claimScenario,
  forgetFiles,
  named,
  rowsFor,
  takeUnclaimedRows,
  type ClaimedScenario,
} from './record/cases.ts';
export { captureCallSite, stackFrames } from './source/call-site.ts';
export { readTitle, type DeclaredTitle } from './source/parse.ts';
export { buildReport, type BuildContext } from './report/build.ts';
export { publishReport, type ReportOptions } from './report/publish.ts';
export { collectMetadata, findProjectRoot, type CollectedMetadata } from './report/metadata.ts';
export { posix, relPath } from './paths.ts';
export { requestedOutput, writeReport } from './report/write.ts';
export { pytestGivenCommand, runPytestGiven } from './report/pytest-given.ts';
export { renderFormats, requestedFormats, type ReportFormat } from './report/render.ts';
export { term, type TermHandle, type TermRef } from './glossary/term.ts';
export { GivenError, invariant, isRefusal, messageOf, prefixed } from './errors.ts';
export { readWorkerGlossary, type GlossaryOptions } from './glossary/read.ts';
export {
  checkGlossary,
  isCodeGlossary,
  loadGlossary,
  resolvedGlossary,
  type CodeGlossaryOptions,
  type GlossaryOption,
} from './glossary/option.ts';
export {
  codeGlossary,
  glossary,
  type CodeGlossary,
  type Declare,
  type GlossarySection,
  type TermOptions,
} from './glossary/code.ts';
export { syncGlossaryModule, type ModuleSync } from './glossary/generate.ts';
