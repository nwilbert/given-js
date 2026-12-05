import { readFileSync } from 'node:fs';
import { parseSync } from 'oxc-parser';
import { shared } from '../shared.ts';
import { type CallSite, describeSite as where } from './call-site.ts';

export type HoleShape =
  | { kind: 'name' | 'expression' | 'fmt' | 'literal'; text: string }
  | { kind: 'phrase'; name: string; whenTrue: string; whenFalse: string };

export type TemplateRead = { holes: HoleShape[] } | { unread: string };

export type ScenarioCallRead =
  | {
      title: string | null;
      table: 'for' | 'each' | null;
      casesArgument: { start: number } | null;
      at: string;
    }
  | { unread: string };

/** The tagged template at `site`, confirmed by its literal parts, with each hole's shape. */
export function readTemplate(site: CallSite, raw: readonly string[]): TemplateRead {
  const file = parsed(site.file);
  if (!file) return { unread: `cannot read ${where(site)}` };
  const found = innermost(file, offsetOf(file, site), (n) => n.type === 'TaggedTemplateExpression');
  if (!found) return { unread: `no tagged template at ${where(site, true)}` };
  const quasi = found.node.quasi as Node;
  const quasis = (quasi.quasis as Node[]).map((q) => (q.value as { raw: string }).raw);
  if (quasis.length !== raw.length || quasis.some((q, i) => q !== raw[i])) {
    return { unread: `the template at ${where(site, true)} no longer matches its call` };
  }
  return { holes: (quasi.expressions as Node[]).map((e) => holeShape(e, file.source)) };
}

/** The `test`, `test.for(…)` or `test.each(…)` call whose arguments hold the `scenario(…)` at `site`. */
export function readScenarioCall(site: CallSite): ScenarioCallRead {
  const file = parsed(site.file);
  if (!file) return { unread: `cannot read ${where(site)}` };
  const found = innermost(file, offsetOf(file, site), (n) => isCallTo(n, 'scenario'));
  if (!found) return { unread: `no scenario(…) call at ${where(site, true)}` };
  const enclosing = found.ancestors.findLast(
    (a) => a.type === 'CallExpression' && (a.arguments as Node[]).includes(found.node),
  );
  const args = (enclosing?.arguments ?? []) as Node[];
  const callee = enclosing?.callee as Node | undefined;
  const tableCall =
    callee && (isCallTo(callee, 'for') || isCallTo(callee, 'each')) ? callee : undefined;
  const rows = (tableCall?.arguments as Node[] | undefined)?.[0];
  return {
    title: args[0] ? declaredTitle(args[0]) : null,
    table: tableCall ? (calleeName(tableCall) as 'for' | 'each') : null,
    casesArgument: rows && isCallTo(rows, 'cases') ? { start: rows.start } : null,
    at: where(site),
  };
}

/** Where the innermost call of `callee` at `site` starts, to tell two calls apart. */
export function nodeStartAt(site: CallSite, callee: string): number | null {
  const file = parsed(site.file);
  if (!file) return null;
  return innermost(file, offsetOf(file, site), (n) => isCallTo(n, callee))?.node.start ?? null;
}

/** Whether `text` is one JavaScript identifier, in any script, reserved words included. */
export function isIdentifier(text: string): boolean {
  return /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u.test(text);
}

/** Drops every parsed file: a worker that runs file after file would otherwise keep them all. */
export function forgetSources(): void {
  files().clear();
}

/**
 * The parameter names of `fn`, parsed from its text: a runner's transform keeps the names but
 * not the text (Babel drops the parentheses of a lone arrow parameter). `null` when a parameter
 * is destructured or the text does not parse.
 */
export function functionParams(fn: (...args: never[]) => unknown): string[] | null {
  const text = fn.toString();
  const node = functionNode(`(${text});`) ?? functionNode(`({${text}});`);
  if (!node) return null;
  const names: string[] = [];
  for (const param of node.params as Node[]) {
    const target =
      param.type === 'AssignmentPattern'
        ? (param.left as Node)
        : param.type === 'RestElement'
          ? (param.argument as Node)
          : param;
    if (target.type !== 'Identifier') return null;
    names.push(target.name as string);
  }
  return names;
}

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

interface ParsedFile {
  source: string;
  lineStarts: number[];
  program: Node;
}

// Shared, so the runner's copy of Core forgets what the test files' copies parsed.
function files(): Map<string, ParsedFile | null> {
  return shared('given-js.sources', () => new Map<string, ParsedFile | null>());
}

function parsed(path: string): ParsedFile | null {
  const cached = files().get(path);
  if (cached !== undefined) return cached;
  let file: ParsedFile | null;
  try {
    const source = readFileSync(path, 'utf8');
    const lineStarts = [0];
    for (let i = 0; i < source.length; i++) if (source[i] === '\n') lineStarts.push(i + 1);
    file = { source, lineStarts, program: parseSync(path, source).program as unknown as Node };
  } catch {
    file = null;
  }
  files().set(path, file);
  return file;
}

// V8 columns and oxc offsets both count UTF-16 code units.
function offsetOf(file: ParsedFile, site: CallSite): number {
  return (file.lineStarts[site.line - 1] ?? Infinity) + site.column - 1;
}

function innermost(
  file: ParsedFile,
  offset: number,
  accept: (node: Node) => boolean,
): { node: Node; ancestors: Node[] } | null {
  let found: { node: Node; ancestors: Node[] } | null = null;
  walk(file.program, [], (node, ancestors) => {
    if (node.start > offset || offset >= node.end) return false;
    if (accept(node)) found = { node, ancestors };
    return true;
  });
  return found;
}

/** Visits nodes depth first; `visit` returns false to skip a node's children. */
function walk(
  value: unknown,
  ancestors: Node[],
  visit: (node: Node, ancestors: Node[]) => boolean,
) {
  if (Array.isArray(value)) {
    for (const child of value) walk(child, ancestors, visit);
    return;
  }
  if (!isNode(value)) return;
  if (!visit(value, ancestors)) return;
  const inner = [...ancestors, value];
  for (const key in value) if (key !== 'parent') walk(value[key], inner, visit);
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';
}

function holeShape(expression: Node, source: string): HoleShape {
  const e = unwrap(expression);
  const text = source.slice(e.start, e.end);
  if (e.type === 'Identifier') return { kind: 'name', text };
  if (e.type === 'ConditionalExpression') {
    const test = unwrap(e.test as Node);
    const whenTrue = stringValue(e.consequent as Node);
    const whenFalse = stringValue(e.alternate as Node);
    if (test.type === 'Identifier' && whenTrue !== null && whenFalse !== null) {
      return { kind: 'phrase', name: test.name as string, whenTrue, whenFalse };
    }
  }
  const first = (e.arguments as Node[] | undefined)?.[0];
  if (first && (isCallTo(e, 'fmt') || isCallTo(e, 'literal'))) {
    return { kind: calleeName(e) as 'fmt' | 'literal', text: source.slice(first.start, first.end) };
  }
  return { kind: 'expression', text };
}

function declaredTitle(node: Node): string | null {
  const title = stringValue(node);
  if (title !== null) return title;
  if (node.type === 'TemplateLiteral' && (node.expressions as Node[]).length === 0) {
    return ((node.quasis as Node[])[0]?.value as { cooked: string | null }).cooked;
  }
  return null;
}

function stringValue(node: Node): string | null {
  const n = unwrap(node);
  return n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
}

function unwrap(node: Node): Node {
  return node.type === 'ParenthesizedExpression' ? unwrap(node.expression as Node) : node;
}

function isCallTo(node: Node, name: string): boolean {
  return node.type === 'CallExpression' && calleeName(node) === name;
}

function calleeName(call: Node): string | null {
  const callee = unwrap(call.callee as Node);
  if (callee.type === 'Identifier') return callee.name as string;
  if (callee.type === 'MemberExpression') {
    const property = callee.property as Node;
    return property.type === 'Identifier' ? (property.name as string) : null;
  }
  return null;
}

function functionNode(code: string): Node | null {
  const { program, errors } = parseSync('function.js', code);
  if (errors.length > 0) return null;
  let found: Node | null = null;
  walk(program, [], (node) => {
    if (found) return false;
    if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
      found = node;
      return false;
    }
    return true;
  });
  return found;
}
