import type { Reporter, TestModule } from 'vitest/node';

export default class SpikeReporter implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]): void {
    for (const m of modules) {
      console.log(`[reporter] ${m.moduleId.split('/').pop() ?? ''}: ${m.state()}`);
      for (const e of m.errors()) console.log(`[reporter]   module error: ${e.message}`);
      for (const t of m.children.allTests()) {
        const errors = t.result().errors?.map((e) => e.message).join(' / ') ?? '';
        const spike = JSON.stringify((t.meta() as { spike?: unknown }).spike);
        console.log(`[reporter]   ${t.fullName} | ${t.result().state} | ${spike}${errors ? ` | ${errors}` : ''}`);
      }
    }
  }
}
