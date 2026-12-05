// Given.js's runner (vitest.dev/advanced/runner): Vitest's TestRunner, or a runner the project
// configured, with documented hooks added that set the current test and tell hook errors apart.
import { pathToFileURL } from 'node:url';
import {
  type CaseRow,
  configure,
  currentRecorder,
  customIdOf,
  endBlockSetup,
  enterBody,
  enterTeardown,
  finishBlock,
  finishTest,
  forgetFiles,
  pendTest,
  printValue,
  rowsFor,
  settleTest,
  startBlock,
  startTest,
  takeUnclaimedRows,
} from '@given-js/core';
import {
  inject,
  TestRunner,
  type RunnerTestCase,
  type RunnerTestFile,
  type RunnerTestSuite,
  type TestTryOptions,
} from 'vitest';
import type { GivenResult } from './meta.ts';

// What the plugin hands this worker through the environment: the locale Core's steps use, and
// the file of a runner the project configured, which Given.js's runner extends.
const locale = process.env.GIVEN_LOCALE;
const configured = process.env.GIVEN_BASE_RUNNER;
const Base = configured
  ? ((await import(pathToFileURL(configured).href)) as { default: typeof TestRunner }).default
  : TestRunner;

// Hooks Vitest's TestRunner leaves undefined, which a configured runner may define.
interface OptionalHooks {
  runTask?: (test: RunnerTestCase) => Promise<void>;
  onTaskFinished?: (test: RunnerTestCase) => unknown;
  onCollected?: (files: RunnerTestFile[]) => unknown;
}
const baseHooks = Base.prototype as OptionalHooks;

interface Attempt {
  test: RunnerTestCase;
  errorsAtStart: number;
  errorsAtFinish: number | null;
  bodyStarted: boolean;
}

let attempt: Attempt | null = null;
// A test whose attempt another test's attempt overlapped, with the error that failed the other:
// it fails with the same error as its own attempt ends.
const overlapped = new Map<RunnerTestCase, Error>();
const caseIndexes = new WeakMap<RunnerTestSuite | RunnerTestFile, Map<object, number>>();

export default class GivenRunner extends Base {
  constructor(...args: ConstructorParameters<typeof TestRunner>) {
    super(...args);
    // Vitest builds a runner for each batch of files it hands a worker, with that run's provided
    // context, so a watch rerun's steps check the glossary as the reporter read it for that run.
    configure({
      ...(locale ? { locale } : {}),
      glossary: inject('givenGlossary') ?? null,
    });
    // TestRunner sets trace as a property, not a method, so it is wrapped here, not overridden.
    const base = this.trace;
    this.trace = <T>(
      name: string,
      attributes: Record<string, unknown> | (() => T),
      cb?: () => T,
    ): T => bounded(base, name, attributes, cb);
  }

  // Vitest's worker collects and runs one file at a time, even a batch a non-isolated single
  // worker gets, so rows still pending here are the file's own.
  async onCollected(files: RunnerTestFile[]): Promise<void> {
    await baseHooks.onCollected?.call(this, files);
    const unclaimed = takeUnclaimedRows();
    const [file] = files;
    if (!unclaimed || !file) return;
    const error = {
      name: unclaimed.name,
      message: unclaimed.message,
      stack: unclaimed.stack ?? '',
    };
    // Beside the error of a file whose collection failed, which says more.
    file.result = {
      ...file.result,
      state: 'fail',
      errors: [...(file.result?.errors ?? []), error],
    };
  }

  // Once per test file, which under isolate: false shares the worker with the files before it.
  override onAfterRunFiles(files: RunnerTestFile[]): void {
    super.onAfterRunFiles(files);
    forgetFiles();
  }

  // Before the block's beforeAll hooks, whose given steps lead each scenario inside it.
  override async onBeforeRunSuite(suite: RunnerTestSuite): Promise<void> {
    // Vitest calls no onAfterRunSuite for a block it skips or whose collection failed, so such a
    // block never starts: left on the stack, it would make every later sibling look concurrent.
    const runs =
      (suite.mode === 'run' || suite.mode === 'queued') && suite.result?.state !== 'fail';
    if (runs) {
      try {
        startBlock(suite.id, parentOf(suite), nameOf(suite));
      } catch (error) {
        // It started beside a running test (describe.concurrent), which fails with the error.
        if (attempt) overlapped.set(attempt.test, error as Error);
      }
    }
    await super.onBeforeRunSuite(suite);
  }

  // After the block's afterAll hooks.
  override async onAfterRunSuite(suite: RunnerTestSuite): Promise<void> {
    try {
      await super.onAfterRunSuite(suite);
    } finally {
      finishBlock(suite.id);
    }
  }

  // Before aroundEach hooks, so a test whose attempt never began still says its body never ran.
  override async onBeforeRunTask(test: RunnerTestCase): Promise<void> {
    await super.onBeforeRunTask(test);
    const row = rowOf(test);
    const keys = test.meta.given?.rowKeys ?? [];
    test.meta.givenResult = emptyResult(row ? caseRow(row, keys, caseIndex(test)) : null);
  }

  // Before the beforeEach hooks of each attempt.
  override onBeforeTryTask(test: RunnerTestCase, options: TestTryOptions): void {
    super.onBeforeTryTask(test, options);
    const row = rowOf(test);
    // Each attempt gets its own copy, so a retry starts from the row as cases(…) declared it.
    const values = row ? { ...row } : null;
    const running = attempt?.test;
    attempt = { test, errorsAtStart: errorCount(test), errorsAtFinish: null, bodyStarted: false };
    try {
      startTest({
        testId: test.id,
        name: nameOf(test),
        scenario: test.meta.given !== undefined,
        row: values,
      });
    } catch (error) {
      if (running && running !== test) overlapped.set(running, error as Error);
      throw error;
    }
  }

  // Replaces Vitest's call of the test function, once every beforeEach hook has passed.
  async runTask(test: RunnerTestCase): Promise<void> {
    if (attempt?.test === test) {
      attempt.bodyStarted = true;
      enterBody();
    }
    if (baseHooks.runTask) await baseHooks.runTask.call(this, test);
    else await TestRunner.getTestFn(test)();
  }

  // After the body and its error, before afterEach hooks, cleanups and fixture teardown.
  async onTaskFinished(test: RunnerTestCase): Promise<void> {
    await baseHooks.onTaskFinished?.call(this, test);
    if (attempt?.test === test) {
      attempt.errorsAtFinish = errorCount(test);
      enterTeardown();
    }
  }

  // After every after hook of the attempt.
  override async onAfterRetryTask(test: RunnerTestCase, options: TestTryOptions): Promise<void> {
    await super.onAfterRetryTask(test, options);
    const current = attempt?.test === test ? attempt : null;
    const refusals = [
      ...(test.meta.givenResult?.refusals ?? []),
      ...refusalsOf(test, current?.errorsAtStart ?? 0),
    ];
    const overlap = overlapped.get(test);
    if (overlap) {
      // Its recording went with the overlap. Vitest fails a test with the error its hook throws.
      overlapped.delete(test);
      if (currentRecorder()?.testId === test.id) finishTest(false);
      test.meta.givenResult = {
        ...emptyResult(test.meta.givenResult?.row ?? null),
        bodyStarted: true,
        refusals: [...refusals, overlap.message],
      };
      throw overlap;
    }
    attempt = null;
    const errorsBeforeTeardown =
      (current?.errorsAtFinish ?? errorCount(test)) - (current?.errorsAtStart ?? 0);
    const bodyStarted = current?.bodyStarted ?? false;
    // A test without scenario that overlapped a later one leaves the slot to it.
    const recorded =
      currentRecorder()?.testId === test.id
        ? finishTest(bodyStarted && errorsBeforeTeardown > 0)
        : null;
    test.meta.givenResult = {
      recorded,
      bodyStarted,
      errorsBeforeTeardown,
      row: test.meta.givenResult?.row ?? null,
      refusals,
    };
  }
}

// Vitest traces each stretch of a run under a name. Two of them tell Core what no hook does: when a
// block's beforeAll hooks end, even failing, and when a test's run ends, its aroundEach hooks and a
// ctx.skip() included.
const TRACED: Partial<Record<string, { begin: () => void; end: () => void }>> = {
  'suite.beforeAll': { begin: () => undefined, end: endBlockSetup },
  'run.test': { begin: pendTest, end: settleTest },
};

function bounded<T>(
  base: TestRunner['trace'],
  name: string,
  attributes: Record<string, unknown> | (() => T),
  cb?: () => T,
): T {
  const run = typeof attributes === 'function' ? attributes : cb;
  const bounds = TRACED[name];
  if (!run || !bounds) return base(name, attributes, cb);
  const wrapped = (async () => {
    bounds.begin();
    try {
      return await run();
    } finally {
      bounds.end();
    }
  }) as () => T;
  return typeof attributes === 'function' ? base(name, wrapped) : base(name, attributes, wrapped);
}

/** The block a block runs in: a top-level describe's `suite` is unset, and its block is the file. */
function parentOf(suite: RunnerTestSuite): string | null {
  return suite.suite?.id ?? (suite.file === suite ? null : suite.file.id);
}

/** Its describe titles and its own, without the file: one worker runs one file at a time. */
function nameOf(task: RunnerTestCase | RunnerTestSuite): string {
  return task.fullTestName ?? task.name;
}

function emptyResult(row: CaseRow | null): GivenResult {
  return { recorded: null, bodyStarted: false, errorsBeforeTeardown: 0, row, refusals: [] };
}

/** The attempt's errors that Given.js raised, read before Vitest drops those of a test.fails. */
function refusalsOf(test: RunnerTestCase, errorsAtStart: number): string[] {
  return (test.result?.errors ?? [])
    .slice(errorsAtStart)
    .filter((error) => error.name === 'GivenError')
    .map((error) => error.message);
}

function errorCount(test: RunnerTestCase): number {
  return test.result?.errors?.length ?? 0;
}

/** A test.for case's row: the one at its position among the tests carrying its scenario ID. */
function rowOf(test: RunnerTestCase): object | undefined {
  const scenarioId = test.meta.given?.scenarioId;
  return scenarioId ? rowsFor(scenarioId)?.[caseIndex(test)] : undefined;
}

/** The row's cells in the order of `keys`, the first row's, whatever order this row lists them in. */
function caseRow(row: object, keys: string[], index: number): CaseRow {
  const values = row as Record<string, unknown>;
  const cells: Record<string, string | boolean> = {};
  for (const key of keys) {
    const value = values[key];
    cells[key] = typeof value === 'boolean' ? value : printValue(value);
  }
  return { cells, customId: customIdOf(row), index };
}

/** Each case's position among its block's tests of the same scenario, counted once per block. */
function caseIndex(test: RunnerTestCase): number {
  const block = test.suite ?? test.file;
  let indexes = caseIndexes.get(block);
  if (!indexes) {
    indexes = new Map();
    const counts = new Map<string, number>();
    for (const task of block.tasks) {
      const scenarioId = task.meta.given?.scenarioId;
      if (scenarioId === undefined) continue;
      const index = counts.get(scenarioId) ?? 0;
      counts.set(scenarioId, index + 1);
      indexes.set(task, index);
    }
    caseIndexes.set(block, indexes);
  }
  return indexes.get(test) ?? -1;
}
