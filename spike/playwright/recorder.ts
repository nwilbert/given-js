// Throwaway: a minimal recorder with step lines and .helper, wrapping each helper call in
// Playwright's test.step. SPIKE_CONTEXT=stack keeps the helper frames on a stack, as the
// integration spec words it; SPIKE_CONTEXT=als follows the async call tree instead.
import { AsyncLocalStorage } from 'node:async_hooks';
import { test, type TestInfo } from '@playwright/test';
import { parseSync } from 'oxc-parser';

type Phase = 'given' | 'when' | 'then';
export interface RecordedStep {
  phase: Phase;
  text: string;
  kind: 'line' | 'helper';
  children: RecordedStep[];
  errors: string[];
}
interface Frame {
  list: RecordedStep[];
  open: RecordedStep | null;
  owner: RecordedStep | null;
}
interface Current {
  info: TestInfo;
  root: Frame;
  stack: Frame[];
  errorsSeen: number;
  lineMarks: 'none' | 'step' | 'annotation';
}

const mode = process.env.SPIKE_CONTEXT ?? 'stack';
const als = new AsyncLocalStorage<Frame>();
let current: Current | null = null;

export function begin(info: TestInfo): void {
  const root: Frame = { list: [], open: null, owner: null };
  current = { info, root, stack: [root], errorsSeen: 0, lineMarks: lineMarks() };
}

export function end(): { steps: RecordedStep[] } | null {
  if (!current) return null;
  attribute(current);
  const steps = current.root.list;
  current = null;
  return { steps };
}

function lineMarks(): Current['lineMarks'] {
  const v = process.env.SPIKE_LINE_MARKS;
  return v === 'step' || v === 'annotation' ? v : 'none';
}

function frame(c: Current): Frame {
  if (mode === 'als') return als.getStore() ?? c.root;
  return c.stack[c.stack.length - 1] ?? c.root;
}

// Soft failures land in testInfo.errors; give the ones added since the last look to the step
// open in the frame that is current now.
function attribute(c: Current): void {
  const fresh = c.info.errors.slice(c.errorsSeen);
  c.errorsSeen = c.info.errors.length;
  const f = frame(c);
  const target = f.open ?? f.owner;
  for (const e of fresh) target?.errors.push(firstLine(e.message));
}

function firstLine(s: string | undefined): string {
  // eslint-disable-next-line no-control-regex
  return (s ?? '').replace(/\u001b\[\d+m/g, '').split('\n')[0] ?? '';
}

function line(phase: Phase) {
  return (strings: TemplateStringsArray | string, ...values: unknown[]): void => {
    const c = current;
    if (!c) return;
    attribute(c);
    const text = typeof strings === 'string' ? strings : String.raw({ raw: strings }, ...values);
    const f = frame(c);
    const step: RecordedStep = { phase, text, kind: 'line', children: [], errors: [] };
    f.list.push(step);
    f.open = step;
    if (c.lineMarks === 'step') void test.step(`${phase} ${text}`, () => undefined);
    if (c.lineMarks === 'annotation') c.info.annotations.push({ type: `given.${phase}`, description: text });
  };
}

function helper(phase: Phase) {
  return <A extends unknown[], R>(template: string, fn: (...args: A) => R) =>
    async (...args: A): Promise<Awaited<R>> => {
      const location = callSite();
      const c = current;
      const text = template.replace(/\{(\w+)\}/g, (_, name: string) => String(args[paramIndex(fn, name)]));
      if (!c) return test.step(text, async () => await fn(...args));
      attribute(c);
      const outer = frame(c);
      const nests = outer.open !== null && outer.open.phase === phase;
      const step: RecordedStep = { phase, text, kind: 'helper', children: [], errors: [] };
      if (nests && outer.open) outer.open.children.push(step);
      else {
        outer.list.push(step);
        outer.open = null;
      }
      const inner: Frame = { list: step.children, open: null, owner: step };
      const run = async () => {
        try {
          return (await fn(...args)) as Awaited<R>;
        } catch (e) {
          step.errors.push(firstLine((e as Error).message));
          throw e;
        } finally {
          attribute(c);
        }
      };
      if (mode === 'als') return test.step(text, () => als.run(inner, run), stepOptions(location));
      c.stack.push(inner);
      try {
        return await test.step(text, run, stepOptions(location));
      } finally {
        c.stack.splice(c.stack.lastIndexOf(inner), 1);
      }
    };
}

interface Location {
  file: string;
  line: number;
  column: number;
}

function stepOptions(location: Location | undefined): { box?: boolean; location?: Location } {
  return {
    ...(process.env.SPIKE_BOX ? { box: true } : {}),
    ...(location && !process.env.SPIKE_NO_LOCATION ? { location } : {}),
  };
}

// The helper's caller: the frame below the wrapper, read from the mapped stack text.
function callSite(): Location | undefined {
  const holder: { stack?: string } = {};
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 3;
  Error.captureStackTrace(holder);
  Error.stackTraceLimit = limit;
  const frame = holder.stack?.split('\n').at(-1) ?? '';
  const m = /\(?([^()\s]+):(\d+):(\d+)\)?$/.exec(frame);
  return m?.[1] ? { file: m[1], line: Number(m[2]), column: Number(m[3]) } : undefined;
}

// Babel drops the parentheses of a lone arrow parameter, so the text is parsed, not matched.
function paramIndex(fn: (...args: never[]) => unknown, name: string): number {
  const { program } = parseSync('helper.js', `(${fn.toString()});`);
  const stmt = program.body[0];
  const expr = stmt?.type === 'ExpressionStatement' ? stmt.expression : null;
  const fnNode = expr?.type === 'ParenthesizedExpression' ? expr.expression : expr;
  if (!fnNode || (fnNode.type !== 'ArrowFunctionExpression' && fnNode.type !== 'FunctionExpression')) return -1;
  return fnNode.params.map((p) => (p.type === 'Identifier' ? p.name : p.type === 'AssignmentPattern' && p.left.type === 'Identifier' ? p.left.name : '?')).indexOf(name);
}

function stepFn(phase: Phase) {
  return Object.assign(line(phase), { helper: helper(phase) });
}

export const Given = stepFn('given');
export const When = stepFn('when');
export const Then = stepFn('then');
