import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import {
  buildReport,
  codeGlossary,
  collectMetadata,
  findProjectRoot,
  GivenError,
  type Glossary,
  posix,
  pytestGivenCommand,
  readWorkerGlossary,
  relPath,
  renderFormats,
  type ReportFormat,
  requestedFormats,
  requestedOutput,
  type RunnerError,
  type ScenarioMeta,
  type ScenarioResult,
  type Status,
  type WorkerGlossary,
  writeReport,
} from '@given-js/core';
import type { Reporter, TestCase, TestModule, Vitest } from 'vitest/node';
import { isRefusal, messageOf, prefixed } from './errors.ts';
import {
  checkGlossary,
  type GlossaryOption,
  isCodeGlossary,
  resolvedGlossary,
} from './glossary.ts';
import { GLOSSARY_KEY, type GivenResult, type ProvideGlossary } from './meta.ts';
import { recordingProjects, reportDir } from './projects.ts';

export interface GivenOptions {
  /** The directory to write `report.json` into; `GIVEN_OUTPUT` otherwise. Without one, nothing is written. */
  output?: string;
  title?: string;
  reportUrl?: string;
  /** Also render the report as HTML or Markdown through pytest-given; `GIVEN_FORMATS` otherwise. */
  formats?: ReportFormat[];
  /**
   * The glossary term refs resolve against, relative to Vitest's root: a Markdown `file`, with
   * the module of term handles to `generate` from it, or a `module` that declares it in code.
   */
  glossary?: GlossaryOption;
  /** The locale `fmt`'s Intl options use, `en-US` by default. */
  locale?: string;
}

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
// The adapter's own sources (src/ or dist/), whose frames a reader never needs.
const SOURCE_DIR = fileURLToPath(new URL('.', import.meta.url));
const VERSION = (
  JSON.parse(readFileSync(resolve(PACKAGE_DIR, 'package.json'), 'utf8')) as { version: string }
).version;

/** Turns every scenario's last attempt into a report scenario and writes the report. */
export class GivenReporter implements Reporter {
  /** The path of the report written by the last run, if any. */
  written: string | null = null;
  private readonly options: GivenOptions;
  private vitest: Vitest | undefined;
  private glossaryOption: GlossaryOption | undefined;
  /** This run's Markdown glossary, as the workers check against it and the report shows it. */
  private markdownGlossary: WorkerGlossary | null = null;

  constructor(options: GivenOptions = {}) {
    checkGlossary(options.glossary);
    this.options = options;
  }

  onInit(vitest: Vitest): void {
    this.vitest = vitest;
    this.glossaryOption = resolvedGlossary(this.options.glossary, vitest.config.root);
  }

  // Before any worker starts, on every run a watch rerun included: one read instead of one in each
  // worker, and a Markdown parser no worker loads.
  onTestRunStart(): void {
    const vitest = this.vitest;
    if (!vitest) return;
    const options = this.glossaryOption;
    // A code glossary's handles are its terms; a hand-written term() it lacks fails the run here
    // at the end instead of in the step.
    this.markdownGlossary =
      options && !isCodeGlossary(options)
        ? readWorkerGlossary(options, projectRoot(vitest.config))
        : null;
    for (const project of recordingProjects(vitest.projects)) {
      (project.provide as ProvideGlossary)(GLOSSARY_KEY, this.markdownGlossary);
    }
  }

  async onTestRunEnd(testModules: readonly TestModule[]): Promise<void> {
    this.written = null;
    const markdownGlossary = this.markdownGlossary;
    this.markdownGlossary = null;
    const vitest = this.vitest;
    if (!vitest) return;
    const [project] = recordingProjects(vitest.projects);
    if (!project) return;
    // --merge-reports reads every blob it is given, and files of a project not selected land in
    // another project, never in this one.
    const modules = testModules
      .filter((module) => module.project === project)
      // Vitest starts the slowest files first, by the durations it cached, and finishes them in
      // any order: by path, the report reads the same from run to run.
      .sort((a, b) => byPath(a.moduleId, b.moduleId));
    const config = vitest.config;
    const root = projectRoot(config);
    // Whether or not a report is to be written, so that a test.fails that swallowed one still fails.
    const refusals = refusalsIn(modules, root);
    if (refusals.length > 0) {
      for (const refusal of refusals) vitest.logger.error(prefixed(refusal));
      process.exitCode = 1;
      return;
    }
    const output = requestedOutput(this.options.output);
    // A shard holds some files only: --merge-reports builds the report from every shard's blob.
    if (config.shard) return;
    if (modules.length === 0 && testModules.length > 0) {
      if (output !== null) {
        vitest.logger.warn(
          prefixed(`no test file ran in the project ${project.name}, so no report is written.`),
        );
      }
      return;
    }
    const results: ScenarioResult[] = [];
    for (const module of modules) {
      for (const testCase of module.children.allTests()) {
        const meta = testCase.meta();
        if (meta.given) results.push(toResult(testCase, meta.given, meta.givenResult));
      }
    }
    const metadata = collectMetadata(
      root,
      modules.map((m) => m.moduleId),
      {
        runner: { name: 'vitest', version: vitest.version },
        recorder: { name: '@given-js/vitest', version: VERSION },
      },
    );
    let built: ReturnType<typeof buildReport>;
    try {
      const glossary = await this.glossary(vitest, root, markdownGlossary);
      built = buildReport(results, {
        glossary,
        root,
        ...metadata,
        timestamp: new Date().toISOString(),
        title: this.options.title ?? null,
        reportUrl: this.options.reportUrl ?? null,
        internalPaths: [SOURCE_DIR],
      });
    } catch (error) {
      if (!(error instanceof GivenError)) throw error;
      // A report the recorder knows to be false is never written, and the run fails.
      vitest.logger.error(prefixed(error.message));
      process.exitCode = 1;
      return;
    }
    const { report, warnings } = built;
    for (const warning of warnings) vitest.logger.warn(prefixed(warning));
    // Built either way, as pytest-given builds it, so its refusals fail a run that writes nothing.
    if (output === null) return;
    this.written = writeReport(
      report,
      resolve(config.root, output, reportDir(config, project.name)),
    );
    const formats = requestedFormats(this.options.formats);
    for (const warning of await renderFormats(this.written, formats, pytestGivenCommand())) {
      vitest.logger.warn(prefixed(warning));
    }
  }

  /**
   * The configured glossary: the Markdown file the run started with, read now when the run had no
   * start (`--merge-reports`), or a code module imported through Vite.
   */
  private async glossary(
    vitest: Vitest,
    root: string,
    markdown: WorkerGlossary | null,
  ): Promise<Glossary | null> {
    const options = this.glossaryOption;
    if (!options) return null;
    if (!isCodeGlossary(options)) {
      const read = markdown ?? readWorkerGlossary(options, root);
      if ('unreadable' in read) throw new GivenError(read.unreadable);
      return read.glossary;
    }
    const shown = relPath(root, options.module);
    let exports: Record<string, unknown>;
    try {
      // In the main process, through Vite, as test files load it; watch mode reloads it on change.
      exports = await vitest.import(posix(options.module));
    } catch (error) {
      // A declaration the module's copy of Core refused speaks for itself.
      if (error instanceof GivenError) throw error;
      throw new GivenError(`cannot load the glossary module ${shown}: ${messageOf(error)}`);
    }
    return codeGlossary(exports, shown, root);
  }
}

function byPath(a: string, b: string): number {
  const [x, y] = [posix(a), posix(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Where the report's paths are relative to: the package the Vitest config belongs to. */
function projectRoot(config: Vitest['config']): string {
  return findProjectRoot(config.config ? dirname(config.config) : config.root);
}

/**
 * What Given.js refused in the workers, each with where: a GivenError fails the run and no report
 * is written, as in the main process.
 */
function refusalsIn(modules: readonly TestModule[], root: string): string[] {
  const refusals = new Set<string>();
  const refused = (errors: readonly { name?: string; message?: string }[], where: string) => {
    for (const error of errors) {
      if (isRefusal(error)) refusals.add(`${error.message ?? ''} (${where})`);
    }
  };
  for (const module of modules) {
    const file = relPath(root, module.moduleId);
    refused(module.errors(), file);
    for (const suite of module.children.allSuites()) {
      refused(suite.errors(), `${file} > ${suite.fullName}`);
    }
    for (const testCase of module.children.allTests()) {
      const where = `${file} > ${testCase.fullName}`;
      for (const refusal of testCase.meta().givenResult?.refusals ?? []) {
        refusals.add(`${refusal} (${where})`);
      }
    }
  }
  return [...refusals];
}

function toResult(
  testCase: TestCase,
  meta: ScenarioMeta,
  given: GivenResult | undefined,
): ScenarioResult {
  const result = testCase.result();
  const errors = (result.errors ?? []).map((error) => toRunnerError(error));
  const hookError = keptFromRunning(testCase, given) ? suiteError(testCase) : null;
  const status = statusOf(testCase, given, hookError !== null);
  const [first, ...further] =
    hookError && status === 'error' && errors.length === 0 ? [hookError] : errors;
  const clean = status === 'passed' || status === 'skipped' || status === 'xfailed';
  return {
    file: testCase.module.moduleId,
    describes: describesOf(testCase),
    title: testCase.name,
    meta,
    row: given?.row ?? null,
    status,
    reason: status === 'skipped' ? reasonOf(testCase) : null,
    error: clean ? null : (first ?? null),
    further: clean ? [] : further,
    durationMs: testCase.diagnostic()?.duration ?? 0,
    recorded: given?.recorded ?? null,
  };
}

function statusOf(testCase: TestCase, given: GivenResult | undefined, hookFailed: boolean): Status {
  const state = testCase.result().state;
  if (state === 'skipped' || state === 'pending') return hookFailed ? 'error' : 'skipped';
  // Vitest turns any error of a test.fails attempt into a pass, a beforeEach hook's included.
  if (state === 'passed') {
    if (!testCase.options.fails) return 'passed';
    return given?.bodyStarted === false ? 'error' : 'xfailed';
  }
  if (!given?.bodyStarted) return 'error';
  // A test.fails body that passed: Vitest adds its error after the body, beside the teardown's.
  if (testCase.options.fails) return 'failed';
  return given.errorsBeforeTeardown > 0 ? 'failed' : 'error';
}

function reasonOf(testCase: TestCase): string | null {
  const result = testCase.result();
  const note = 'note' in result ? result.note : undefined;
  if (note) return note;
  return testCase.options.mode === 'todo' ? 'todo' : null;
}

/**
 * A test declared to run that Vitest never reached: a failed beforeAll skipped it. The runner's
 * onBeforeRunTask, which every reached test passes, a skipped one included, writes `given`; the
 * main process keeps the mode collection gave, so `test.skip` and `describe.skip` stay apart.
 */
function keptFromRunning(testCase: TestCase, given: GivenResult | undefined): boolean {
  const mode = testCase.options.mode;
  return given === undefined && mode !== 'skip' && mode !== 'todo';
}

/** A failed beforeAll leaves its error on the suite, beside any error an afterAll adds. */
function suiteError(testCase: TestCase): RunnerError | null {
  let parent = testCase.parent;
  while (parent.type === 'suite' && parent.errors().length === 0) parent = parent.parent;
  const error = parent.errors()[0];
  return error ? toRunnerError(error) : null;
}

function describesOf(testCase: TestCase): string[] {
  const names: string[] = [];
  for (let parent = testCase.parent; parent.type === 'suite'; parent = parent.parent) {
    names.unshift(parent.name);
  }
  return names;
}

interface ReportedError {
  name?: string;
  message?: string;
  stacks?: { method: string; file: string; line: number; column: number }[];
  diff?: string;
  cause?: unknown;
}

/** Vitest's serialization keeps a chain of causes that leads back into itself; it ends there. */
function toRunnerError(error: ReportedError, seen = new Set<unknown>([error])): RunnerError {
  const next = error.cause;
  const cause = typeof next === 'object' && next !== null && !seen.has(next) ? next : null;
  if (cause) seen.add(cause);
  return {
    name: error.name ?? 'Error',
    message: error.message ?? '',
    frames: (error.stacks ?? []).map((s) => ({
      file: s.file,
      line: s.line,
      column: s.column,
      func: s.method,
    })),
    diff: error.diff ? stripVTControlCharacters(error.diff) : null,
    cause: cause ? toRunnerError(cause, seen) : null,
  };
}
