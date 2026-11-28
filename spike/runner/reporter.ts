import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Reporter, TestCase, TestModule } from 'vitest/node';
import type { GivenMeta } from './recorder.ts';

interface Expectations {
  expected?: string;
  expectShared?: string[];
  expectSoft?: { before: number; steps: number[] };
}

type Meta = Expectations & { given?: GivenMeta };

export default class SpikeReporter implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]): void {
    const rows: unknown[] = [];
    let mismatches = 0;
    for (const m of modules) {
      for (const e of m.errors()) console.log(`[reporter] module error in ${m.moduleId}: ${e.message}`);
      for (const s of m.children.allSuites()) {
        for (const e of s.errors()) console.log(`[reporter] suite error in ${s.fullName}: ${e.message}`);
      }
      for (const t of m.children.allTests()) {
        const meta = t.meta() as Meta;
        const checks = check(t, meta);
        mismatches += checks.filter((c) => c.startsWith('MISMATCH')).length;
        console.log(`[reporter] ${t.fullName} | ${status(t, meta)} | ${checks.join(', ') || '-'}`);
        rows.push({ id: t.id, name: t.fullName, state: t.result().state, meta });
      }
    }
    console.log(`[reporter] ${String(mismatches)} mismatches`);
    const sequences = new Map<string, number>();
    for (const row of rows as { meta: { base?: string[] } }[]) {
      const key = JSON.stringify(row.meta.base ?? null);
      sequences.set(key, (sequences.get(key) ?? 0) + 1);
    }
    for (const [key, n] of sequences) console.log(`[reporter] base runner hooks ${key}: ${String(n)} tests`);
    const out = resolve(import.meta.dirname, process.env.SPIKE_OUT ?? 'out/report.json');
    mkdirSync(dirname(out), { recursive: true });
    rows.sort((a, b) => ((a as { id: string }).id < (b as { id: string }).id ? -1 : 1));
    writeFileSync(out, JSON.stringify(rows, null, 2));
  }
}

function status(t: TestCase, meta: Meta): string {
  const state = t.result().state;
  const given = meta.given;
  if (state === 'skipped' && suiteErrors(t)) return 'error';
  // Vitest turns any error of a test.fails attempt into a pass, a beforeEach hook's included.
  if (state === 'passed' && t.options.fails) return given?.bodyStarted === false ? 'error' : 'xfailed';
  if (state !== 'failed') return state;
  if (!given) return 'failed (no meta)';
  if (!given.bodyStarted) return 'error';
  return given.errorsBeforeTeardown > 0 ? 'failed' : 'error';
}

// A beforeAll hook that failed leaves its error on the suite and marks the tests under it skipped.
function suiteErrors(t: TestCase): boolean {
  for (let p = t.parent; ; p = p.parent) {
    if (p.errors().length > 0) return true;
    if (p.type === 'module') return false;
  }
}

function check(t: TestCase, meta: Meta): string[] {
  const out: string[] = [];
  const verdict = (label: string, want: unknown, got: unknown): void => {
    const ok = JSON.stringify(want) === JSON.stringify(got);
    out.push(ok ? `ok ${label}` : `MISMATCH ${label}: want ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  if (meta.expected) verdict('status', meta.expected, status(t, meta));
  if (meta.expectShared) verdict('shared', meta.expectShared, meta.given?.shared);
  if (meta.expectSoft) {
    verdict('soft', meta.expectSoft, {
      before: meta.given?.errorsBeforeSteps,
      steps: meta.given?.steps.map((s) => s.errors),
    });
  }
  return out;
}
