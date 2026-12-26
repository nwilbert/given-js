// `@given-js/core/adapter`: what the adapters use to record a run, report it and run the `given`
// command. It promises nothing to anyone else: the adapters pin Core's exact version.
export type * from './schema.ts';
export { allSteps } from './schema.ts';
export type * from './capture.ts';
export { narrationText, piecesText, scenarioKey, stepTitle, UNNAMED_PROJECT } from './capture.ts';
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
} from './record/running.ts';
export { releaseImages } from './record/images.ts';
export { stageImages } from './record/staging.ts';
export { Staging } from './report/staging.ts';
export type { Image, ImageSource } from './images.ts';
export type { TestIdentity } from './record/recorder.ts';
export {
  configure,
  setEnv,
  setWorkerEnv,
  workerEnv,
  type StepMirror,
  type WorkerGlossary,
  type WorkerSettings,
} from './settings.ts';
export {
  claimScenario,
  forgetFiles,
  rowsFor,
  takeUnclaimedRows,
  type ClaimedScenario,
} from './record/cases.ts';
export { caseRow, isObjectRow } from './record/case-row.ts';
export { captureCallSite, stackFrames } from './source/call-site.ts';
export { readScenarioCall } from './source/parse.ts';
export { type FixtureDefinition, readFixtures, readUses } from './source/fixtures.ts';
export { publishReport, type ReportOptions } from './report/publish.ts';
export { checkLint, lintEnabled, type LintOption } from './lint/config.ts';
export type { LintFinding, RuleId, Severity } from './lint/catalog.ts';
export { lintSummary } from './lint/summary.ts';
export { findProjectRoot } from './report/metadata.ts';
export { comparePaths, posix, relPath } from './paths.ts';
export { requestedOutput } from './report/write.ts';
export { givenCommand } from './command/main.ts';
export type {
  CommandAdapter,
  GlossaryConfig,
  OwnAdapter,
  WithoutGiven,
} from './command/adapters.ts';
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
export { syncGlossaryModule } from './glossary/generate.ts';
