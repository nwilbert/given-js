import { readFileSync } from 'node:fs';
import {
  type Argument,
  type ArrowFunctionExpression,
  type CallExpression,
  type Function as FunctionNode,
  type Node,
  type ObjectExpression,
  type ParamPattern,
  parseSync,
  type Program,
  type TaggedTemplateExpression,
  visitorKeys,
} from 'oxc-parser';
import { shared } from '../shared.ts';
import type { CallSite, SubstitutionShape, TitlePiece } from '../capture.ts';
import { describeSite as where } from './call-site.ts';

export type TemplateRead = { substitutions: SubstitutionShape[] } | { unread: string };

export type ScenarioCallRead =
  | {
      title: string | null;
      table: 'for' | 'each' | null;
      casesArgument: { start: number } | null;
    }
  | { unread: string };

/** The tagged template at `site`, confirmed by its literal parts, with each substitution's shape. */
export function readTemplate(site: CallSite, raw: readonly string[]): TemplateRead {
  const file = parsed(site.file);
  if (!file) return { unread: `cannot read ${where(site)}` };
  const found = innermost(file, offsetOf(file, site), isTaggedTemplate);
  if (!found) return { unread: `no tagged template at ${where(site, true)}` };
  const { quasi } = found.node;
  const quasis = quasi.quasis.map((q) => q.value.raw);
  if (quasis.length !== raw.length || quasis.some((q, i) => q !== raw[i])) {
    return { unread: `the template at ${where(site, true)} no longer matches its call` };
  }
  return { substitutions: quasi.expressions.map((e) => substitutionShape(e, file.source)) };
}

/** The `test`, `test.for(…)` or `test.each(…)` call whose arguments hold the `scenario(…)` at `site`. */
export function readScenarioCall(site: CallSite): ScenarioCallRead {
  const file = parsed(site.file);
  if (!file) return { unread: `cannot read ${where(site)}` };
  const found = innermost(file, offsetOf(file, site), (n) => isCallTo(n, 'scenario'));
  if (!found) return { unread: `no scenario(…) call at ${where(site, true)}` };
  const enclosing = callTaking(found);
  const args = enclosing?.arguments ?? [];
  const callee = enclosing?.callee;
  const tableCall = callee?.type === 'CallExpression' ? callee : undefined;
  const table = tableCall ? tableOf(tableCall) : null;
  const rows = table ? tableCall?.arguments[0] : undefined;
  return {
    title: args[0] ? declaredTitle(args[0]) : null,
    table,
    casesArgument: rows && isCallTo(rows, 'cases') ? { start: rows.start } : null,
  };
}

/** A declared title: its text, with each substitution as the source writes it, and its pieces. */
export interface DeclaredTitle {
  title: string;
  pieces: TitlePiece[];
}

/** The title of the test whose arguments hold the `scenario(…)` at `site`, when it is a literal. */
export function readTitle(site: CallSite): DeclaredTitle | null {
  const file = parsed(site.file);
  if (!file) return null;
  const found = innermost(file, offsetOf(file, site), (n) => isCallTo(n, 'scenario'));
  const declared = found && callTaking(found)?.arguments[0];
  if (!declared) return null;
  const node = unwrap(declared);
  const text = stringValue(node);
  if (text !== null) return { title: text, pieces: [{ literal: text }] };
  if (node.type !== 'TemplateLiteral') return null;
  const pieces = node.quasis.flatMap((quasi, i): TitlePiece[] => {
    const expression = node.expressions[i];
    const literal = quasi.value.cooked ?? '';
    return [
      ...(literal ? [{ literal }] : []),
      ...(expression ? [titleSubstitution(expression, file.source)] : []),
    ];
  });
  return {
    title: pieces.map((p) => ('literal' in p ? p.literal : p.substitution)).join(''),
    pieces,
  };
}

/** Where the innermost call of `callee` at `site` starts, to tell two calls apart. */
export function nodeStartAt(site: CallSite, callee: string): number | null {
  const file = parsed(site.file);
  if (!file) return null;
  return innermost(file, offsetOf(file, site), (n) => isCallTo(n, callee))?.node.start ?? null;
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
  for (const param of node.params) {
    const name = paramName(param);
    if (name === null) return null;
    names.push(name);
  }
  return names;
}

interface ParsedFile {
  source: string;
  lineStarts: number[];
  program: Program;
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
    file = { source, lineStarts, program: parseSync(path, source).program };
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

function innermost<T extends Node>(
  file: ParsedFile,
  offset: number,
  accept: (node: Node) => node is T,
): { node: T; ancestors: Node[] } | null {
  let found: { node: T; ancestors: Node[] } | null = null;
  walk(file.program, [], (node, ancestors) => {
    if (node.start > offset || offset >= node.end) return false;
    if (accept(node)) found = { node, ancestors };
    return true;
  });
  return found;
}

/** Visits nodes depth first; `visit` returns false to skip a node's children. */
function walk(node: Node, ancestors: Node[], visit: (node: Node, ancestors: Node[]) => boolean) {
  if (!visit(node, ancestors)) return;
  const inner = [...ancestors, node];
  // The one untyped step: a node read by the names of its child fields.
  const fields = node as unknown as Record<string, unknown>;
  for (const key of visitorKeys[node.type] ?? []) {
    const child = fields[key];
    for (const each of Array.isArray(child) ? (child as unknown[]) : [child]) {
      if (isNode(each)) walk(each, inner, visit);
    }
  }
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';
}

function isTaggedTemplate(node: Node): node is TaggedTemplateExpression {
  return node.type === 'TaggedTemplateExpression';
}

function substitutionShape(expression: Argument, source: string): SubstitutionShape {
  const e = unwrap(expression);
  const text = source.slice(e.start, e.end);
  if (e.type === 'Identifier') return { kind: 'name', text };
  if (e.type === 'ConditionalExpression') {
    const test = unwrap(e.test);
    const whenTrue = stringValue(e.consequent);
    const whenFalse = stringValue(e.alternate);
    if (test.type === 'Identifier' && whenTrue !== null && whenFalse !== null) {
      return { kind: 'phrase', name: test.name, whenTrue, whenFalse };
    }
  }
  if (e.type === 'CallExpression') {
    const first = e.arguments[0];
    const kind = calleeName(e);
    if (first && (kind === 'fmt' || kind === 'literal')) {
      return { kind, text: source.slice(first.start, first.end) };
    }
  }
  return { kind: 'expression', text };
}

/** On one line, since a title is one. */
function titleSubstitution(expression: Argument, source: string): TitlePiece {
  const written = source.slice(expression.start, expression.end).replace(/\s+/g, ' ');
  return { substitution: '${' + written + '}', shape: substitutionShape(expression, source) };
}

/** The call that takes `found`, the `scenario(…)` itself or an object spreading it, as an argument. */
function callTaking(found: {
  node: CallExpression;
  ancestors: Node[];
}): CallExpression | undefined {
  const options = spreadInto(found.node, found.ancestors) ?? found.node;
  return found.ancestors.findLast(
    (a): a is CallExpression => a.type === 'CallExpression' && a.arguments.includes(options),
  );
}

/** The object literal `{ ...call, … }` that spreads `call`, as in `{ ...scenario(), timeout }`. */
function spreadInto(call: CallExpression, ancestors: Node[]): ObjectExpression | undefined {
  const [object, spread] = ancestors.slice(-2);
  return spread?.type === 'SpreadElement' &&
    spread.argument === call &&
    object?.type === 'ObjectExpression'
    ? object
    : undefined;
}

function declaredTitle(node: Argument): string | null {
  const title = stringValue(node);
  if (title !== null) return title;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? null;
  }
  return null;
}

function stringValue(node: Argument): string | null {
  const n = unwrap(node);
  return n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
}

function unwrap(node: Argument): Argument {
  return node.type === 'ParenthesizedExpression' ? unwrap(node.expression) : node;
}

function isCallTo(node: Node, name: string): node is CallExpression {
  return node.type === 'CallExpression' && calleeName(node) === name;
}

function calleeName(call: CallExpression): string | null {
  const callee = unwrap(call.callee);
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression') {
    return callee.property.type === 'Identifier' ? callee.property.name : null;
  }
  return null;
}

function tableOf(call: CallExpression): 'for' | 'each' | null {
  const name = calleeName(call);
  return name === 'for' || name === 'each' ? name : null;
}

function paramName(param: ParamPattern): string | null {
  const target =
    param.type === 'AssignmentPattern'
      ? param.left
      : param.type === 'RestElement'
        ? param.argument
        : param;
  return target.type === 'Identifier' ? target.name : null;
}

function functionNode(code: string): ArrowFunctionExpression | FunctionNode | null {
  const { program, errors } = parseSync('function.js', code);
  if (errors.length > 0) return null;
  let found: ArrowFunctionExpression | FunctionNode | null = null;
  walk(program, [], (node) => {
    if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') found = node;
    return !found;
  });
  return found;
}
