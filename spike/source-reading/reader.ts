// Spike 1: throwaway. Source reading as Core would do it, for the cost measurement.
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll } from 'vitest';
import { collect } from './probe.ts';

interface Read {
  holes: string[] | undefined;
}

const byStrings = new WeakMap<TemplateStringsArray, Read>();
const files = new Map<string, { lineStarts: number[]; nodes: ReturnType<typeof collect> }>();
const timing = { calls: 0, misses: 0, stackMs: 0, parseMs: 0, lookupMs: 0, totalMs: 0 };
const variant = process.env.SPIKE_VARIANT ?? 'read';

export function Step(strings: TemplateStringsArray, ...values: unknown[]): void {
  const t0 = performance.now();
  timing.calls++;
  if (variant !== 'noop') {
    let read = variant === 'nocache' ? undefined : byStrings.get(strings);
    if (!read) {
      timing.misses++;
      read = readCallSite(strings);
      byStrings.set(strings, read);
    }
    if (read.holes?.length !== values.length) throw new Error(`unread call site: ${strings.raw.join('${}')}`);
  }
  timing.totalMs += performance.now() - t0;
}

function readCallSite(strings: TemplateStringsArray): Read {
  const t0 = performance.now();
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 1;
  const holder: { stack?: string } = {};
  Error.captureStackTrace(holder, Step);
  Error.stackTraceLimit = limit;
  const match = /(?:\(|at )((?:file:\/\/\/)?(?:[A-Za-z]:)?[^():?]+)(?:\?[^:]*)?:(\d+):(\d+)\)?$/.exec(holder.stack ?? '');
  const t1 = performance.now();
  timing.stackMs += t1 - t0;
  if (!match) return { holes: undefined };
  const file = match[1]!.startsWith('file:') ? fileURLToPath(match[1]!) : match[1]!;
  let entry = files.get(file);
  if (!entry) {
    const source = readFileSync(file, 'utf8');
    const lineStarts = [0];
    for (let i = 0; i < source.length; i++) if (source[i] === '\n') lineStarts.push(i + 1);
    entry = { lineStarts, nodes: collect(file, source) };
    files.set(file, entry);
    timing.parseMs += performance.now() - t1;
  }
  const t2 = performance.now();
  const offset = entry.lineStarts[Number(match[2]) - 1]! + Number(match[3]) - 1;
  const node = entry.nodes
    .filter((n) => n.kind === 'tag' && n.start <= offset && offset < n.end)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  timing.lookupMs += performance.now() - t2;
  const matches = node && node.quasis.join('\u0000') === strings.raw.join('\u0000');
  return { holes: matches ? node.holes : undefined };
}

afterAll(() => {
  appendFileSync(process.env.SPIKE_TIMING_FILE ?? 'timing.jsonl', JSON.stringify({ variant, pid: process.pid, ...timing }) + '\n');
});
