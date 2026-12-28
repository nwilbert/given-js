// Given.js's runner (vitest.dev/advanced/runner): Vitest's TestRunner, or a runner the project
// configured, with documented hooks added that set the current test and tell hook errors apart.
import { pathToFileURL } from 'node:url';
import {
  type CaseRow,
  caseRow,
  configure,
  endBlockSetup,
  enterBody,
  enterTeardown,
  finishBlock,
  finishTest,
  forgetFiles,
  GivenError,
  isRefusal,
  rowsFor,
  startBlock,
  startTest,
  workerEnv,
} from '@given-js/core/adapter';
import {
  inject,
  TestRunner,
  type RunnerTestCase,
  type RunnerTestFile,
  type RunnerTestSuite,
  type TestTryOptions,
} from 'vitest';
import { handOver } from './images.ts';
import { GLOSSARY_KEY, type GivenResult, IMAGES_KEY, type Inject } from './meta.ts';

// What the plugin hands this worker through the environment, besides Core's settings: the file of a
// runner the project configured, which Given.js's runner extends.
const configured = process.env.GIVEN_BASE_RUNNER;
const Base = configured
  ? ((await import(pathToFileURL(configured).href)) as { default: typeof TestRunner }).default
  : TestRunner;

// Hooks Vitest's TestRunner leaves undefined, which a configured runner may define.
interface OptionalHooks {
  runTask?: (test: RunnerTestCase) => Promise<void>;
  onTaskFinished?: (test: RunnerTestCase) => unknown;
}
const baseHooks = Base.prototype as OptionalHooks;

interface Attempt {
  test: RunnerTestCase;
  errorsAtStart: number;
  /** Null until the body starts: a soft failure in a hook lets it start with an error. */
  errorsAtBody: number | null;
  errorsAtFinish: number | null;
}

let attempt: Attempt | null = null;
const caseIndexes = new WeakMap<RunnerTestSuite | RunnerTestFile, Map<object, number>>();

export default class GivenRunner extends Base {
  private readonly imageRoute = (inject as Inject)(IMAGES_KEY) ?? null;

  constructor(...args: ConstructorParameters<typeof TestRunner>) {
    super(...args);
    // Vitest builds a runner for each batch of files it hands a worker, with that run's provided
    // context, so a watch rerun's steps check the glossary as the reporter read it for that run.
    configure({ ...workerEnv(), glossary: (inject as Inject)(GLOSSARY_KEY) ?? null });
  }

  // Once per test file, which under isolate: false shares the worker with the files before it.
  override onAfterRunFiles(files: RunnerTestFile[]): void {
    super.onAfterRunFiles(files);
    forgetFiles();
  }

  // Before the block's beforeAll hooks, whose given steps lead each scenario inside it.
  override async onBeforeRunSuite(suite: RunnerTestSuite): Promise<void> {
    // Vitest calls no onAfterRunSuite for a block it skips or whose collection failed.
    const runs =
      (suite.mode === 'run' || suite.mode === 'queued') && suite.result?.state !== 'fail';
    if (runs) startBlock(suite.id, nameOf(suite), isConcurrent(suite));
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
    endBlockSetup();
    const row = rowOf(test);
    test.meta.givenResult = emptyResult(row ? caseRow(row, Object.keys(row)) : null);
  }

  // Before the beforeEach hooks of each attempt.
  override onBeforeTryTask(test: RunnerTestCase, options: TestTryOptions): void {
    super.onBeforeTryTask(test, options);
    const row = rowOf(test);
    // Each attempt gets its own copy, so a retry starts from the row as its test.for declared it.
    const values = row ? { ...row } : null;
    attempt = { test, errorsAtStart: errorCount(test), errorsAtBody: null, errorsAtFinish: null };
    const scenario = test.meta.given !== undefined;
    if (scenario && isConcurrent(test)) {
      throw new GivenError(
        `scenario "${nameOf(test)}" is concurrent, and Given.js records one test at a time per worker. Set concurrent: false on it and on the describes around it.`,
      );
    }
    startTest({ testId: test.id, name: nameOf(test), scenario, row: values });
  }

  // Replaces Vitest's call of the test function, once every beforeEach hook has passed.
  async runTask(test: RunnerTestCase): Promise<void> {
    if (attempt?.test === test) {
      attempt.errorsAtBody = errorCount(test);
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
    attempt = null;
    const errorsAtBody = current?.errorsAtBody ?? null;
    const errorsAtFinish = current?.errorsAtFinish ?? errorCount(test);
    const recorded = finishTest(test.id);
    test.meta.givenResult = {
      recorded,
      bodyStarted: errorsAtBody !== null,
      bodyErrors: errorsAtBody === null ? 0 : errorsAtFinish - errorsAtBody,
      row: test.meta.givenResult?.row ?? null,
      refusals,
      // After the after hooks, one of which may give a test back the file system it replaced.
      ...handOver(recorded, this.imageRoute),
    };
  }
}

/** Whether it or a block around it runs at once with its siblings. */
function isConcurrent(task: RunnerTestCase | RunnerTestSuite): boolean {
  return task.concurrent === true || (task.suite !== undefined && isConcurrent(task.suite));
}

/** Its describe titles and its own, without the file: one worker runs one file at a time. */
function nameOf(task: RunnerTestCase | RunnerTestSuite): string {
  return task.fullTestName ?? task.name;
}

function emptyResult(row: CaseRow | null): GivenResult {
  return { recorded: null, bodyStarted: false, bodyErrors: 0, row, refusals: [] };
}

/** The attempt's errors that Given.js raised, read before Vitest drops those of a test.fails. */
function refusalsOf(test: RunnerTestCase, errorsAtStart: number): string[] {
  return (test.result?.errors ?? [])
    .slice(errorsAtStart)
    .filter(isRefusal)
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
