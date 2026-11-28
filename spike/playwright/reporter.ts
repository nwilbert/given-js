// Throwaway: compares each attempt's recorded helper tree with Playwright's test.step tree and
// writes what a Given.js reporter would read, so an unsharded and a merged run can be diffed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import type { RecordedStep } from './recorder.ts';

const CASE_ATTACHMENT = '_given-js.case';

interface Tree {
  title: string;
  children: Tree[];
}

export default class SpikeReporter implements Reporter {
  private readonly rows: unknown[] = [];
  private mismatches = 0;

  onTestEnd(test: TestCase, result: TestResult): void {
    const att = result.attachments.find((a) => a.name === CASE_ATTACHMENT);
    const recorded = att?.body ? (JSON.parse(att.body.toString('utf8')) as { workerTestId: string; retry: number; steps: RecordedStep[] }) : null;
    const pw = result.steps.flatMap((s) => pwTree(s));
    const ours = recorded ? recorded.steps.flatMap(helperTree) : null;
    const same = ours !== null && JSON.stringify(pw) === JSON.stringify(ours);
    const expectSame = !test.annotations.some((a) => a.type === 'expect-tree-mismatch');
    const label = `${test.parent.project()?.name ?? ''} › ${test.titlePath().slice(3).join(' › ')} #${result.retry}`;
    if (recorded && same !== expectSame) {
      this.mismatches++;
      console.log(`\n✗ ${label}: tree ${same ? 'matched, mismatch expected' : 'mismatch'}`);
      console.log('  playwright:', JSON.stringify(pw));
      console.log('  ours:      ', JSON.stringify(ours));
    }
    const hooks = result.steps.filter((s) => s.category === 'hook').map((s) => s.title);
    const locations = result.steps.flatMap(stepsOf).filter((s) => s.category === 'test.step').map((s) => `${s.title}@${s.location ? `${base(s.location.file)}:${s.location.line}` : '-'}`);
    this.rows.push({
      id: test.id,
      workerTestId: recorded?.workerTestId,
      idsAgree: recorded ? recorded.workerTestId === test.id : null,
      title: test.titlePath(),
      project: test.parent.project()?.name,
      tags: test.tags,
      annotations: test.annotations.map((a) => a.type),
      expectedStatus: test.expectedStatus,
      retry: result.retry,
      status: result.status,
      treesAgree: recorded ? same : null,
      hooks,
      pwSteps: result.steps.flatMap(stepsOf).filter((s) => s.category === 'test.step').map((s) => `${'  '.repeat(s.titlePath().length - 1)}${s.title} [${s.duration}ms]`),
      locations,
      errors: result.errors.map((e) => firstLine(e.message)),
      recorded: recorded?.steps,
    });
  }

  onEnd(): void {
    const out = process.env.SPIKE_OUT ?? 'spike/playwright/out/report.json';
    mkdirSync(dirname(out), { recursive: true });
    this.rows.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    writeFileSync(out, JSON.stringify(this.rows, null, 2));
    console.log(`\nspike reporter: ${this.rows.length} attempts, ${this.mismatches} unexpected tree results → ${out}`);
  }

  printsToStdio(): boolean {
    return false;
  }
}

function stepsOf(s: TestStep): TestStep[] {
  return [s, ...s.steps.flatMap(stepsOf)];
}

function pwTree(s: TestStep): Tree[] {
  const children = s.steps.flatMap(pwTree);
  return s.category === 'test.step' && !s.title.startsWith('given ') && !s.title.startsWith('when ') && !s.title.startsWith('then ') ? [{ title: s.title, children }] : children;
}

function helperTree(s: RecordedStep): Tree[] {
  const children = s.children.flatMap(helperTree);
  return s.kind === 'helper' ? [{ title: s.text, children }] : children;
}

function base(file: string): string {
  return file.split(/[\\/]/).pop() ?? file;
}

function firstLine(s: string | undefined): string {
  // eslint-disable-next-line no-control-regex
  return (s ?? '').replace(/\u001b\[\d+m/g, '').split('\n')[0] ?? '';
}
