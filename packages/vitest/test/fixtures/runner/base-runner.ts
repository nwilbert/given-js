// Stands in for a runner a project configured itself: it overrides the hooks Given.js's runner does.
import { TestRunner, type RunnerTestCase, type TestTryOptions } from 'vitest';

interface BaseMeta {
  base?: string[];
}

export default class BaseRunner extends TestRunner {
  override async onBeforeRunTask(test: RunnerTestCase): Promise<void> {
    await super.onBeforeRunTask(test);
    (test.meta as BaseMeta).base = ['onBeforeRunTask'];
  }

  override onBeforeTryTask(test: RunnerTestCase, options: TestTryOptions): void {
    super.onBeforeTryTask(test, options);
    (test.meta as BaseMeta).base?.push('onBeforeTryTask');
  }

  async runTask(test: RunnerTestCase): Promise<void> {
    (test.meta as BaseMeta).base?.push('runTask');
    await TestRunner.getTestFn(test)();
  }

  onTaskFinished(test: RunnerTestCase): void {
    (test.meta as BaseMeta).base?.push('onTaskFinished');
  }

  override async onAfterRetryTask(test: RunnerTestCase, options: TestTryOptions): Promise<void> {
    await super.onAfterRetryTask(test, options);
    (test.meta as BaseMeta).base?.push('onAfterRetryTask');
  }
}
