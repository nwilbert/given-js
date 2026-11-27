// Spike 1: throwaway. Tags that record how each mapping method sees their call site.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { findSourceMap } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCallSites } from 'node:util';
import { parseSync } from 'oxc-parser';

interface Position {
  file: string;
  line: number; // 1-based
  column: number; // 1-based
}

interface Located {
  line: number;
  column: number;
  holes: string[];
  rawMatches: boolean;
  title?: string;
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(outDir, { recursive: true });
const mode = process.env.SPIKE_MODE ?? 'unknown';
const outFile = join(outDir, `${mode}.jsonl`);

export function probe(strings: TemplateStringsArray, ...values: unknown[]) {
  record('tag', strings, values, probe);
  return {
    Then: function Then(strings: TemplateStringsArray, ...values: unknown[]): void {
      record('tag', strings, values, Then);
    },
  };
}

/** Stands in for `scenario(…)`: the title is read from the enclosing `test` call. */
export function scenarioProbe(label: string): object {
  record('call', Object.assign([label], { raw: [label] }) as unknown as TemplateStringsArray, [], scenarioProbe);
  return {};
}

function record(
  kind: 'tag' | 'call',
  strings: TemplateStringsArray,
  values: unknown[],
  fn: (...args: never[]) => unknown,
): void {
  const t0 = performance.now();
  const raw = rawCallSite(fn);
  const t1 = performance.now();
  const viaFindSourceMap = raw ? mapWithFindSourceMap(raw) : undefined;
  const t2 = performance.now();
  const viaGetCallSites = callSiteFromGetCallSites();
  const viaStackText = callSiteFromStackText();
  const candidates = { raw, viaFindSourceMap, viaGetCallSites, viaStackText };
  const located = Object.fromEntries(
    Object.entries(candidates).map(([name, pos]) => [name, pos ? locate(kind, pos, strings) : undefined]),
  );
  appendFileSync(
    outFile,
    JSON.stringify({
      mode,
      kind,
      text: strings.raw.join('${}'),
      values: values.map((v) => String(v)),
      sourceMapsEnabled: process.sourceMapsEnabled,
      prepareStackTraceInstalled: typeof Error.prepareStackTrace === 'function',
      candidates,
      located,
      microseconds: { rawCallSite: (t1 - t0) * 1000, findSourceMap: (t2 - t1) * 1000 },
    }) + '\n',
  );
}

function rawCallSite(fn: (...args: never[]) => unknown): Position | undefined {
  const previous = Error.prepareStackTrace;
  Error.prepareStackTrace = (_error, sites) => sites;
  const holder: { stack?: NodeJS.CallSite[] } = {};
  Error.captureStackTrace(holder, fn);
  const sites = holder.stack;
  Error.prepareStackTrace = previous;
  const site = sites?.[0];
  if (!site) return undefined;
  const file = site.getFileName() ?? site.getScriptNameOrSourceURL();
  return { file, line: site.getLineNumber() ?? 0, column: site.getColumnNumber() ?? 0 };
}

function mapWithFindSourceMap(pos: Position): Position | { missing: string } {
  const map = findSourceMap(pos.file);
  if (!map) return { missing: `no source map for ${pos.file}` };
  const origin = map.findOrigin(pos.line, pos.column);
  if (!('fileName' in origin)) return { missing: 'no origin' };
  return { file: origin.fileName, line: origin.lineNumber, column: origin.columnNumber };
}

function callSiteFromGetCallSites(): Position | undefined {
  // frames: [0] this function, [1] record, [2] probe or Then, [3] the caller
  const site = getCallSites({ sourceMap: true })[3];
  if (!site) return undefined;
  return { file: site.scriptName, line: site.lineNumber, column: site.columnNumber ?? site.column };
}

function callSiteFromStackText(): Position | undefined {
  // Whatever Error.prepareStackTrace is installed (Vite's interceptor, Node's source maps) maps it.
  const lines = (new Error().stack ?? '').split('\n');
  // [0] message, [1] this function, [2] record, [3] probe or Then, [4] the caller
  const match = /(?:\(|at )((?:file:\/\/\/)?(?:[A-Za-z]:)?[^():?]+)(?:\?[^:]*)?:(\d+):(\d+)\)?$/.exec(lines[4] ?? '');
  if (!match) return undefined;
  return { file: match[1] ?? '', line: Number(match[2]), column: Number(match[3]) };
}

interface Node {
  kind: 'tag' | 'call';
  start: number;
  end: number;
  quasis: string[];
  holes: string[];
  title?: string;
}

const parsed = new Map<string, { lineStarts: number[]; nodes: Node[] }>();

function locate(kind: 'tag' | 'call', pos: Position | { missing: string }, strings: TemplateStringsArray): Located | string {
  if ('missing' in pos) return pos.missing;
  const file = pos.file.startsWith('file:') ? fileURLToPath(pos.file) : pos.file;
  let entry = parsed.get(file);
  if (!entry) {
    let source: string;
    try {
      source = readFileSync(file, 'utf8');
    } catch {
      return `unreadable ${file}`;
    }
    const lineStarts = [0];
    for (let i = 0; i < source.length; i++) if (source[i] === '\n') lineStarts.push(i + 1);
    entry = { lineStarts, nodes: collect(file, source) };
    parsed.set(file, entry);
  }
  const offset = (entry.lineStarts[pos.line - 1] ?? NaN) + pos.column - 1;
  const node = entry.nodes
    .filter((n) => n.kind === kind && n.start <= offset && offset < n.end)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  if (!node) return `no ${kind} at ${String(pos.line)}:${String(pos.column)}`;
  const line = entry.lineStarts.findLastIndex((s) => s <= node.start) + 1;
  return {
    line,
    column: node.start - (entry.lineStarts[line - 1] ?? 0) + 1,
    holes: node.holes,
    rawMatches: kind === 'call' || node.quasis.join('\u0000') === strings.raw.join('\u0000'),
    ...(node.title === undefined ? {} : { title: node.title }),
  };
}

type AnyNode = Record<string, unknown> & { type: string; start: number; end: number };

export function collect(file: string, source: string): Node[] {
  const nodes: Node[] = [];
  walk(parseSync(file, source).program, [], (node, ancestors) => {
    if (node.type === 'TaggedTemplateExpression') {
      const quasi = node.quasi as { quasis: { value: { raw: string } }[]; expressions: AnyNode[] };
      nodes.push({
        kind: 'tag',
        start: node.start,
        end: node.end,
        quasis: quasi.quasis.map((q) => q.value.raw),
        holes: quasi.expressions.map((e) => source.slice(e.start, e.end)),
      });
    }
    if (node.type === 'CallExpression' && (node.callee as AnyNode).type === 'Identifier' && (node.callee as { name: string }).name === 'scenarioProbe') {
      // The enclosing `test(…)` or `test.for(…)(…)` call takes the title first.
      const parent = ancestors.findLast((a) => a.type === 'CallExpression');
      const first = (parent?.arguments as AnyNode[] | undefined)?.[0];
      nodes.push({
        kind: 'call',
        start: node.start,
        end: node.end,
        quasis: [],
        holes: [],
        title: first?.type === 'Literal' ? String(first.value) : `<${first?.type ?? 'none'}>`,
      });
    }
  });
  return nodes;
}

function walk(node: unknown, ancestors: AnyNode[], visit: (node: AnyNode, ancestors: AnyNode[]) => void): void {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, ancestors, visit);
    return;
  }
  if (node === null || typeof node !== 'object') return;
  const n = node as AnyNode;
  if (typeof n.type === 'string') visit(n, ancestors);
  const next = typeof n.type === 'string' ? [...ancestors, n] : ancestors;
  for (const key in n) if (key !== 'parent') walk(n[key], next, visit);
}
