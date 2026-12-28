// Vitest's results as Core takes them: each scenario test's last attempt, and what Given.js refused.
import { stripVTControlCharacters } from 'node:util';
import {
  isRefusal,
  relPath,
  resolvedTitle,
  type RunnerError,
  type ScenarioMeta,
  type ScenarioResult,
  type Status,
} from '@given-js/core/adapter';
import type { TestCase, TestModule } from 'vitest/node';
import type { GivenResult } from './meta.ts';

/** What Vitest joins a test's full name with. */
export const SEPARATOR = ' > ';

/** Every scenario's results, in the order of `modules` and as each declares them. */
export function scenarioResults(modules: readonly TestModule[]): ScenarioResult[] {
  return modules.flatMap((module) => {
    const scenarios = [...module.children.allTests()].flatMap((testCase) => {
      const { given: meta, givenResult } = testCase.meta();
      return meta ? [{ testCase, meta, givenResult }] : [];
    });
    const titles = new Map(
      [...Map.groupBy(scenarios, ({ meta }) => meta.scenarioId)].map(([id, cases]) => {
        const shown = cases.map(({ testCase }) => testCase.name);
        return [id, resolvedTitle(cases[0]?.meta.title ?? null, shown, false)];
      }),
    );
    return scenarios.map(({ testCase, meta, givenResult }) => {
      const title = titles.get(meta.scenarioId) ?? null;
      return toResult(testCase, { ...meta, title }, givenResult);
    });
  });
}

/**
 * What Given.js refused in the workers, each with where: a GivenError fails the run and no report
 * is written, as in the main process.
 */
export function refusalsIn(modules: readonly TestModule[], root: string): string[] {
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
      refused(suite.errors(), `${file}${SEPARATOR}${suite.fullName}`);
    }
    for (const testCase of module.children.allTests()) {
      const where = `${file}${SEPARATOR}${testCase.fullName}`;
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
  return {
    file: testCase.module.moduleId,
    describes: describesOf(testCase),
    title: testCase.name,
    meta,
    row: given?.row ?? null,
    status,
    reason: status === 'skipped' ? reasonOf(testCase) : null,
    setupPassed: bodyStarted(given),
    errors: hookError && errors.length === 0 ? [hookError] : errors,
    durationMs: testCase.diagnostic()?.duration ?? 0,
    recorded: given?.recorded ?? null,
  };
}

function statusOf(testCase: TestCase, given: GivenResult | undefined, hookFailed: boolean): Status {
  const state = testCase.result().state;
  if (state === 'skipped' || state === 'pending') return hookFailed ? 'error' : 'skipped';
  const bodyFailed = given?.body === 'failed';
  // Vitest turns any error of a test.fails attempt into a pass, a hook's included.
  if (state === 'passed') {
    if (!testCase.options.fails) return 'passed';
    return bodyFailed ? 'xfailed' : 'error';
  }
  if (!bodyStarted(given)) return 'error';
  // A test.fails body that passed: Vitest adds its error after the body, beside the teardown's.
  if (testCase.options.fails) return 'failed';
  return bodyFailed ? 'failed' : 'error';
}

function bodyStarted(given: GivenResult | undefined): boolean {
  return given !== undefined && given.body !== 'unstarted';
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
