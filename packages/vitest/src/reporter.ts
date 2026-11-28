import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildReport,
  collectMetadata,
  findProjectRoot,
  GivenError,
  type GlossaryOptions,
  readGlossary,
  renderCommand,
  renderFormats,
  requestedFormats,
  type RunnerError,
  type ScenarioMeta,
  type ScenarioResult,
  type Status,
  writeReport,
} from '@given-js/core';
import type { Reporter, TestCase, TestModule, Vitest } from 'vitest/node';
import type { GivenResult } from './meta.ts';

export interface GivenOptions {
  /** The directory to write `report.json` into; `GIVEN_OUTPUT` otherwise. Without one, nothing is written. */
  output?: string;
  title?: string;
  reportUrl?: string;
  /** Also render the report as HTML or Markdown through pytest-given; `GIVEN_FORMATS` otherwise. */
  formats?: ('html' | 'md')[];
  /** The Markdown glossary term refs resolve against, its file relative to Vitest's root. */
  glossary?: GlossaryOptions;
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

  constructor(options: GivenOptions = {}) {
    this.options = options;
  }

  onInit(vitest: Vitest): void {
    this.vitest = vitest;
  }

  onTestRunEnd(testModules: readonly TestModule[]): void {
    this.written = null;
    const vitest = this.vitest;
    const fromEnv = process.env.GIVEN_OUTPUT;
    const output = this.options.output ?? (fromEnv === '' ? undefined : fromEnv);
    if (!vitest || !output) return;
    const config = vitest.config;
    const root = findProjectRoot(config.config ? dirname(config.config) : config.root);
    const results: ScenarioResult[] = [];
    for (const module of testModules) {
      for (const testCase of module.children.allTests()) {
        const meta = testCase.meta();
        if (meta.given) results.push(toResult(testCase, meta.given, meta.givenResult));
      }
    }
    const metadata = collectMetadata(
      root,
      testModules.map((m) => m.moduleId),
      {
        runner: { name: 'vitest', version: vitest.version },
        recorder: { name: '@given-js/vitest', version: VERSION },
      },
    );
    let built: ReturnType<typeof buildReport>;
    try {
      const options = this.options.glossary;
      const glossary = options
        ? readGlossary({ ...options, file: resolve(config.root, options.file) }, root)
        : null;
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
      vitest.logger.error(error.message);
      process.exitCode = 1;
      return;
    }
    const { report, warnings } = built;
    for (const warning of warnings) vitest.logger.warn(warning);
    this.written = writeReport(report, resolve(config.root, output));
    const formats = requestedFormats(this.options.formats);
    if (formats.length > 0) {
      for (const warning of renderFormats(this.written, formats, renderCommand()).warnings) {
        vitest.logger.warn(warning);
      }
    }
  }
}

function toResult(
  testCase: TestCase,
  meta: ScenarioMeta,
  given: GivenResult | undefined,
): ScenarioResult {
  const result = testCase.result();
  const errors = (result.errors ?? []).map(toRunnerError);
  const hookError = suiteError(testCase);
  const status = statusOf(testCase, given, hookError !== null);
  const [first, ...further] =
    hookError && status === 'error' && errors.length === 0 ? [hookError] : errors;
  return {
    testId: testCase.id,
    file: testCase.module.moduleId,
    describes: describesOf(testCase),
    title: testCase.name,
    meta,
    row: given?.row ?? null,
    status,
    reason: status === 'skipped' ? reasonOf(testCase) : null,
    error:
      status === 'passed' || status === 'skipped' || status === 'xfailed' ? null : (first ?? null),
    further: status === 'passed' || status === 'skipped' || status === 'xfailed' ? [] : further,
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

/** A failed beforeAll leaves its error on the suite and the tests under it skipped. */
function suiteError(testCase: TestCase): RunnerError | null {
  for (let parent = testCase.parent; ; parent = parent.parent) {
    const error = parent.errors()[0];
    if (error) return toRunnerError(error);
    if (parent.type === 'module') return null;
  }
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

function toRunnerError(error: ReportedError): RunnerError {
  const cause = error.cause;
  return {
    name: error.name ?? 'Error',
    message: error.message ?? '',
    frames: (error.stacks ?? []).map((s) => ({
      file: s.file,
      line: s.line,
      column: s.column,
      func: s.method,
    })),
    diff: error.diff ? stripAnsi(error.diff) : null,
    cause: typeof cause === 'object' && cause !== null ? toRunnerError(cause) : null,
  };
}

function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex -- ANSI color codes
  return text.replace(/\u001b\[[0-9;]*m/g, '');
}
