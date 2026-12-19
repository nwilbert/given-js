// What the adapters use: a suite reaches Core only through its adapter's re-exports.
export type * from './schema.ts';
export type * from './capture.ts';
export { narrationText, piecesText, scenarioKey, stepTitle, UNNAMED_PROJECT } from './capture.ts';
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
  setEnv,
  setWorkerEnv,
  workerEnv,
  type StepMirror,
  type WorkerGlossary,
  type WorkerSettings,
} from './settings.ts';
export { attach, Given, Then, When, type StepTag, type ThenChain } from './record/steps.ts';
export {
  cases,
  claimScenario,
  forgetFiles,
  rowsFor,
  takeUnclaimedRows,
  type ClaimedScenario,
} from './record/cases.ts';
export { caseRow, isObjectRow, named } from './record/case-row.ts';
export { captureCallSite, stackFrames } from './source/call-site.ts';
export { checkScenarioSite, readTitle } from './source/parse.ts';
export { type FixtureDefinition, readFixtures, readUses } from './source/fixtures.ts';
export { publishReport, type ReportOptions } from './report/publish.ts';
export { checkLint, lintEnabled, type LintOption } from './lint/config.ts';
export type { LintFinding, RuleId, Severity } from './lint/catalog.ts';
export { lintSummary } from './lint/summary.ts';
export { findProjectRoot } from './report/metadata.ts';
export { posix, relPath } from './paths.ts';
export { requestedOutput } from './report/write.ts';
export { givenCommand, type OwnAdapter } from './command/main.ts';
export type { CommandAdapter, GlossaryConfig, WithoutGiven } from './command/glossary.ts';
export { term, type TermHandle, type TermRef } from './glossary/term.ts';
export { GivenError, isRefusal, messageOf, prefixed } from './errors.ts';
export { readWorkerGlossary } from './glossary/read.ts';
export {
  checkGlossary,
  generatesModule,
  isCodeGlossary,
  loadGlossary,
  resolvedGlossary,
  type GlossaryOption,
} from './glossary/option.ts';
export {
  glossary,
  type CodeGlossary,
  type Declare,
  type GlossarySection,
  type TermOptions,
} from './glossary/code.ts';
export { syncGlossaryModule } from './glossary/generate.ts';
