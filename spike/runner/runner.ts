// The custom runner (vitest.dev/advanced/runner) that spikes 2, 3 and 5 test: Vitest's own TestRunner
// with a few documented hooks added.
import { pathToFileURL } from 'node:url';
import { TestRunner, type RunnerTestCase, type RunnerTestSuite, type TestTryOptions } from 'vitest';
import { attribute, errorCount, sharedStepsFor, state, type GivenMeta } from './recorder.ts';

// A runner the project configured itself becomes the base class, so its hooks run beneath ours. The
// plugin would move it from `test.runner` to this variable; workers inherit the environment.
const configured = process.env.GIVEN_BASE_RUNNER;
const Base = configured
  ? ((await import(pathToFileURL(configured).href)) as { default: typeof TestRunner }).default
  : TestRunner;

// Hooks Vitest's TestRunner leaves undefined, which a configured base runner may define.
interface OptionalHooks {
  runTask?: (test: RunnerTestCase) => Promise<void>;
  onTaskFinished?: (test: RunnerTestCase) => unknown;
}
const baseHooks = Base.prototype as OptionalHooks;

export default class GivenRunner extends Base {
  override async onBeforeRunSuite(suite: RunnerTestSuite): Promise<void> {
    await super.onBeforeRunSuite(suite);
    // Run in order, a block starts only while its parent is the innermost running one.
    const top = state.suites.at(-1);
    if (top && (suite.suite ?? suite.file) !== top && suite !== suite.file) {
      state.warnings.push(`"${suite.name}" started beside "${top.name}": concurrent blocks`);
    }
    if (suite !== suite.file) state.childrenStarted.add((suite.suite ?? suite.file).id);
    state.suites.push(suite);
  }

  override async onAfterRunSuite(suite: RunnerTestSuite): Promise<void> {
    state.suites.splice(state.suites.lastIndexOf(suite), 1);
    if (state.suites.length === 0 && state.warnings.length) console.log(`[runner] ${state.warnings.join('; ')}`);
    await super.onAfterRunSuite(suite);
  }

  // Before aroundEach hooks, so a test whose attempt never began still says its body never ran.
  override async onBeforeRunTask(test: RunnerTestCase): Promise<void> {
    await super.onBeforeRunTask(test);
    state.childrenStarted.add((test.suite ?? test.file).id);
    (test.meta as { given?: Partial<GivenMeta> }).given = { bodyStarted: false };
  }

  // Before the beforeEach hooks of this attempt.
  override onBeforeTryTask(test: RunnerTestCase, options: TestTryOptions): void {
    super.onBeforeTryTask(test, options);
    const count = errorCount(test);
    state.attempt = {
      test,
      phase: 'setup',
      shared: sharedStepsFor(test),
      steps: [],
      errorsBeforeSteps: 0,
      start: count,
      counted: count,
      bodyStarted: false,
    };
  }

  // Replaces Vitest's call of the test function, once every beforeEach hook has passed.
  async runTask(test: RunnerTestCase): Promise<void> {
    if (state.attempt) {
      state.attempt.phase = 'body';
      state.attempt.bodyStarted = true;
    }
    if (baseHooks.runTask) await baseHooks.runTask.call(this, test);
    else await TestRunner.getTestFn(test)();
  }

  // After the body and its error, before afterEach hooks, cleanups and fixture teardown.
  async onTaskFinished(test: RunnerTestCase): Promise<void> {
    await baseHooks.onTaskFinished?.call(this, test);
    const attempt = state.attempt;
    if (attempt?.test !== test) return;
    attribute(attempt);
    attempt.errorsAtFinish = errorCount(test);
    attempt.phase = 'teardown';
  }

  // After every after hook of this attempt; a retry overwrites what an earlier attempt wrote.
  override async onAfterRetryTask(test: RunnerTestCase, options: TestTryOptions): Promise<void> {
    await super.onAfterRetryTask(test, options);
    const attempt = state.attempt;
    if (attempt?.test !== test) return;
    const atFinish = attempt.errorsAtFinish ?? attempt.counted;
    const given: GivenMeta = {
      shared: attempt.shared,
      steps: attempt.steps,
      errorsBeforeSteps: attempt.errorsBeforeSteps,
      bodyStarted: attempt.bodyStarted,
      errorsBeforeTeardown: atFinish - attempt.start,
      errorsInTeardown: errorCount(test) - atFinish,
    };
    (test.meta as { given?: GivenMeta }).given = given;
    state.attempt = undefined;
  }
}
