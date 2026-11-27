// Spike 4: throwaway. Reads the call site of `cases(…)` and `scenario(…)` the way spike 1 reads a step's.
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'oxc-parser';

export interface CallSite {
  file: string;
  line: number;
  column: number;
}

export type AnyNode = Record<string, unknown> & { type: string; start: number; end: number };

export interface FoundCall {
  site: CallSite;
  node: AnyNode;
  ancestors: AnyNode[];
}

export function where(site: CallSite): string {
  return `${relative(process.cwd(), site.file).replaceAll('\\', '/')}:${String(site.line)}`;
}

export function callSite(fn: (...args: never[]) => unknown): CallSite | undefined {
  if (process.env.SPIKE_NO_SOURCE === '1') return undefined;
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 1;
  const holder: { stack?: string } = {};
  Error.captureStackTrace(holder, fn);
  Error.stackTraceLimit = limit;
  const match = /(?:\(|at )((?:file:\/\/\/)?(?:[A-Za-z]:)?[^():?]+)(?:\?[^:]*)?:(\d+):(\d+)\)?$/.exec(holder.stack ?? '');
  if (!match) return undefined;
  const file = match[1]!.startsWith('file:') ? fileURLToPath(match[1]!) : match[1]!;
  return { file, line: Number(match[2]), column: Number(match[3]) };
}

const files = new Map<string, { lineStarts: number[]; program: AnyNode } | undefined>();

/** The innermost call of `name` at the call site, with its ancestors, outermost first. */
export function findCall(site: CallSite, name: string): FoundCall | undefined {
  let entry = files.get(site.file);
  if (!files.has(site.file)) {
    try {
      const source = readFileSync(site.file, 'utf8');
      const lineStarts = [0];
      for (let i = 0; i < source.length; i++) if (source[i] === '\n') lineStarts.push(i + 1);
      entry = { lineStarts, program: parseSync(site.file, source).program as unknown as AnyNode };
    } catch {
      entry = undefined;
    }
    files.set(site.file, entry);
  }
  if (!entry) return undefined;
  const offset = entry.lineStarts[site.line - 1]! + site.column - 1;
  let found: FoundCall | undefined;
  walk(entry.program, [], (node, ancestors) => {
    if (node.type === 'CallExpression' && calleeName(node) === name && node.start <= offset && offset < node.end) {
      found = { site, node, ancestors }; // later matches are nested deeper
    }
  });
  return found;
}

export function calleeName(call: AnyNode): string | undefined {
  const callee = call.callee as AnyNode;
  if (callee.type === 'Identifier') return callee.name as string;
  if (callee.type === 'MemberExpression') return ((callee.property as AnyNode).name as string | undefined) ?? undefined;
  return undefined;
}

function walk(node: unknown, ancestors: AnyNode[], visit: (node: AnyNode, ancestors: AnyNode[]) => void): void {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, ancestors, visit);
    return;
  }
  if (node === null || typeof node !== 'object') return;
  const n = node as AnyNode;
  const isNode = typeof n.type === 'string';
  if (isNode) visit(n, ancestors);
  const next = isNode ? [...ancestors, n] : ancestors;
  for (const key in n) if (key !== 'parent') walk(n[key], next, visit);
}
