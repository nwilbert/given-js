import type { Reporter, TestModule } from 'vitest/node';

export default class SpikeReporter implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]): void {
    for (const m of modules) {
      for (const t of m.children.allTests()) {
        const meta = t.meta() as { spike?: unknown };
        console.log(`[reporter] ${t.fullName} | ${t.result().state} | ${JSON.stringify(meta.spike)}`);
      }
    }
  }
}
