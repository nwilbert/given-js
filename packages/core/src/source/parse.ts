import { readFileSync } from 'node:fs';
import {
  type Argument,
  type ArrowFunctionExpression,
  type CallExpression,
  type Function as FunctionNode,
  type Node,
  type ParamPattern,
  parseSync,
  type Program,
  type TaggedTemplateExpression,
  visitorKeys,
} from 'oxc-parser';
import { GivenError } from '../errors.ts';
import { shared } from '../shared.ts';
import {
  type CallSite,
  type LoggedReading,
  rowKeyOf,
  type SubstitutionShape,
  type TermReading,
  type TitlePiece,
} from '../capture.ts';
import { describeSite as where } from './call-site.ts';

export type TemplateRead = { substitutions: SubstitutionShape[] } | { unread: string };

/** The test a `scenario(…)` marks, as the call that takes it declares it. */
export interface ScenarioCall {
  /** The test's title, its term handles as term refs; null when it is no literal. */
  title: TitlePiece[] | null;
  table: 'for' | 'each' | null;
  casesArgument: { start: number } | null;
}

/** The tagged template at `site`, confirmed by its literal parts, with each substitution's shape. */
export function readTemplate(site: CallSite, raw: readonly string[]): TemplateRead {
  const found = nodeAt(site, isTaggedTemplate, 'tagged template');
  if ('unread' in found) return found;
  const { node, file } = found;
  const { quasi } = node;
  const quasis = quasi.quasis.map((q) => q.value.raw);
  if (quasis.length !== raw.length || quasis.some((q, i) => q !== raw[i])) {
    return { unread: `the template at ${where(site, true)} no longer matches its call` };
  }
  return { substitutions: quasi.expressions.map((e) => substitutionShape(e, file.source)) };
}

/**
 * The `test`, `test.for(…)` or `test.each(…)` call whose arguments hold the `scenario(…)` at `site`,
 * or null where the source cannot be read. Refuses a `scenario(…)` that no call takes, such as one
 * bound to a variable: a scenario's source is its `scenario(…)` call, so every test it marks would
 * show at that line. The title's term refs are the readings made in it, of those `readingsFor` the test
 * whose call starts there, but for what names one of the `rowKeys` in its scope.
 */
export function readScenarioCall(
  site: CallSite | null,
  readingsFor: (start: number) => readonly LoggedReading[] = () => [],
  rowKeys: readonly string[] = [],
): ScenarioCall | null {
  if (!site) return null;
  const found = nodeAt(site, (n) => isCallTo(n, 'scenario'), 'scenario(…) call');
  if ('unread' in found) return null;
  const { file } = found;
  const enclosing = callTaking(found);
  if (!enclosing) {
    throw new GivenError(
      `scenario(…) at ${where(site)} is not in a test's options, so the report would show each test it marks at that line. Call scenario() in each test's own options: test('…', scenario(), …).`,
    );
  }
  const { arguments: args, callee } = enclosing;
  const tableCall = callee.type === 'CallExpression' ? callee : undefined;
  const table = tableCall ? tableOf(tableCall) : null;
  const rows = table ? tableCall?.arguments[0] : undefined;
  const readings = readingsFor(enclosing.start).flatMap(({ name, display, site: at }) =>
    at?.file === site.file ? [{ term: { name, display }, offset: offsetOf(file, at) }] : [],
  );
  return {
    title: args[0] ? titlePieces(args[0], { source: file.source, readings, rowKeys }) : null,
    table,
    casesArgument: rows && isCallTo(rows, 'cases') ? { start: rows.start } : null,
  };
}

/** Where the innermost call of `callee` at `site` starts, to tell two calls apart. */
export function nodeStartAt(site: CallSite, callee: string): number | null {
  const found = nodeAt(site, (n) => isCallTo(n, callee), callee);
  return 'unread' in found ? null : found.node.start;
}

/** The innermost node at `site` that `accept` takes; `what` names it where there is none. */
export function nodeAt<T extends Node>(
  site: CallSite,
  accept: (node: Node, offset: number) => node is T,
  what: string,
): { node: T; ancestors: Node[]; file: ParsedFile } | { unread: string } {
  const file = parsed(site.file);
  if (!file) return { unread: `cannot read ${where(site)}` };
  const offset = offsetOf(file, site);
  const found = innermost(file, offset, (node): node is T => accept(node, offset));
  return found ? { ...found, file } : { unread: `no ${what} at ${where(site, true)}` };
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

export interface ParsedFile {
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

interface TitleSource {
  source: string;
  readings: { term: TermReading; offset: number }[];
  rowKeys: readonly string[];
}

/** On one line, since a title is one. */
function titleSubstitution(expression: Argument, title: TitleSource): TitlePiece {
  const { source, readings, rowKeys } = title;
  const { start, end } = expression;
  const substitution = '${' + source.slice(start, end).replace(/\s+/g, ' ') + '}';
  const shape = substitutionShape(expression, source);
  const key = rowKeyOf(shape);
  const read =
    key !== null && rowKeys.includes(key)
      ? undefined
      : readings.findLast(({ offset }) => start <= offset && offset < end);
  return read ? { substitution, term: read.term } : { substitution, shape };
}

/** The call that takes `found` as an argument, or an object holding it: `{ ...scenario(), timeout }`. */
function callTaking(found: {
  node: CallExpression;
  ancestors: Node[];
}): CallExpression | undefined {
  const { node, ancestors } = found;
  const at = ancestors.findLastIndex((ancestor) => !DETAILS.has(ancestor.type));
  const call = ancestors[at];
  const argument = ancestors[at + 1] ?? node;
  return call?.type === 'CallExpression' && call.arguments.some((each) => each === argument)
    ? call
    : undefined;
}

// What stands between a `scenario(…)` and the call whose options hold it.
const DETAILS = new Set<Node['type']>([
  'ArrayExpression',
  'MemberExpression',
  'ObjectExpression',
  'ParenthesizedExpression',
  'Property',
  'SpreadElement',
]);

/** A title's text and substitutions; null when it is neither a string nor a template. */
function titlePieces(declared: Argument, title: TitleSource): TitlePiece[] | null {
  const node = unwrap(declared);
  const text = stringValue(node);
  if (text !== null) return [{ literal: text }];
  if (node.type !== 'TemplateLiteral') return null;
  return node.quasis.flatMap((quasi, i): TitlePiece[] => {
    const expression = node.expressions[i];
    const literal = quasi.value.cooked ?? '';
    return [
      ...(literal ? [{ literal }] : []),
      ...(expression ? [titleSubstitution(expression, title)] : []),
    ];
  });
}

function stringValue(node: Argument): string | null {
  const n = unwrap(node);
  return n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
}

/** The expression inside parentheses and TypeScript's assertions, which change no value. */
export function unwrap(node: Argument): Argument {
  switch (node.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
      return unwrap(node.expression);
    default:
      return node;
  }
}

function isCallTo(node: Node, name: string): node is CallExpression {
  return node.type === 'CallExpression' && calleeName(node) === name;
}

export function calleeName(call: CallExpression): string | null {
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
