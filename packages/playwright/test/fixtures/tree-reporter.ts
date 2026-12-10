// Prints each test's own steps as Playwright's step tree holds them, with the line of each.
import type { FullConfig, Reporter, Suite, TestStep } from '@playwright/test/reporter';

export default class TreeReporter implements Reporter {
  private suite: Suite | undefined;
  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }
  onEnd() {
    for (const test of this.suite?.allTests() ?? []) {
      const shown = (steps: TestStep[], depth: number): string[] =>
        steps.flatMap((step) =>
          step.category === 'test.step'
            ? [`${'  '.repeat(depth)}${step.title} @${step.location?.line}`, ...shown(step.steps, depth + 1)]
            : shown(step.steps, depth),
        );
      console.log(`TREE ${JSON.stringify([test.title, shown(test.results.at(-1)?.steps ?? [], 0)])}`);
    }
  }
}
