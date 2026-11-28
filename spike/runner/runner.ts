// The custom runner (vitest.dev/advanced/runner) that spikes 2, 3 and 5 test: Vitest's own TestRunner
// with a few documented hooks added.
import { TestRunner, type RunnerTestCase, type RunnerTestSuite, type TestTryOptions } from 'vitest';
import { attribute, errorCount, sharedStepsFor, state, type GivenMeta } from './recorder.ts';

export default class GivenRunner extends TestRunner {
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
    await TestRunner.getTestFn(test)();
  }

  // After the body and its error, before afterEach hooks, cleanups and fixture teardown.
  onTaskFinished(test: RunnerTestCase): void {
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
