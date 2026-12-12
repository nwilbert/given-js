// What a runner's fixtures use, read where a call defines them or takes a function: Playwright names a
// fixture's dependencies by what its function's first parameter destructures, and reports no more.
import type {
  ArrowFunctionExpression,
  CallExpression,
  Function as FunctionNode,
  Node,
  ObjectExpression,
  PropertyKey,
  Program,
} from 'oxc-parser';
import type { CallSite } from '../capture.ts';
import { calleeName, nodeAt } from './parse.ts';

/** The names a function's first parameter destructures. */
export type UsesRead = { uses: string[] } | { unread: string };

/** An option as written, which the runner gives its meaning. */
export type OptionValue = string | number | boolean | null;

export type FixtureDefinition = {
  name: string;
  /** Null where it has none, so that it keeps those of the definition it overrides. */
  options: Record<string, OptionValue> | null;
} & UsesRead;

export type FixturesRead = { fixtures: FixtureDefinition[] } | { unread: string };

/** The call's name, null where there is no call. */
export type CallRead = { callee: string | null } & UsesRead;

/** The fixtures the object literal of the call at `site` defines, as `extend({ … })` does. */
export function readFixtures(site: CallSite): FixturesRead {
  const found = callAt(site);
  if ('unread' in found) return found;
  const { node: call, file } = found;
  const { program } = file;
  const [first] = call.arguments;
  const literal = first && bare(first);
  if (literal?.type !== 'ObjectExpression') return { unread: 'its fixtures are no object literal' };
  return { fixtures: definitions(literal, program) };
}

/** What the function that the call at `site` takes last destructures, as a test or hook takes one. */
export function readUses(site: CallSite): CallRead {
  const found = callAt(site);
  if ('unread' in found) return { callee: null, ...found };
  const { node: call, file } = found;
  const last = call.arguments.at(-1);
  const fn = last && functionOf(bare(last), file.program);
  return { callee: calleeName(call), ...(fn ? usesOf(fn) : NOT_DECLARED) };
}

type FunctionLike = ArrowFunctionExpression | FunctionNode;

const NOT_DECLARED = { unread: 'its function is not declared in its file' };

/** The innermost call whose callee holds `site`, where V8 places a call. */
function callAt(site: CallSite) {
  return nodeAt(
    site,
    (node, offset): node is CallExpression =>
      node.type === 'CallExpression' && node.callee.start <= offset && offset < node.callee.end,
    'call',
  );
}

function definitions(literal: ObjectExpression, program: Program): FixtureDefinition[] {
  return literal.properties.flatMap((property): FixtureDefinition[] => {
    if (property.type !== 'Property') return [];
    const name = keyName(property);
    if (name === null) return [];
    const value = bare(property.value);
    const [fixture, given] =
      value.type === 'ArrayExpression' && value.elements.length === 2 ? value.elements : [value];
    if (!fixture || fixture.type === 'SpreadElement') return [];
    const options = given === undefined ? null : optionsOf(given);
    if (options === 'unread')
      return [{ name, options: null, unread: 'its options are not literals' }];
    return [{ name, options, ...fixtureUses(bare(fixture), program) }];
  });
}

function fixtureUses(value: Node, program: Program): UsesRead {
  // A value instead of a function, such as an option's: Playwright sets it up from nothing.
  if (value.type === 'Literal' || value.type === 'ObjectExpression') return { uses: [] };
  const fn = functionOf(value, program);
  return fn ? usesOf(fn) : NOT_DECLARED;
}

function optionsOf(given: Node | null): Record<string, OptionValue> | 'unread' {
  if (given?.type !== 'ObjectExpression') return 'unread';
  const options: Record<string, OptionValue> = {};
  for (const property of given.properties) {
    const name = property.type === 'Property' ? keyName(property) : null;
    const value = property.type === 'Property' ? bare(property.value) : null;
    const literal = value?.type === 'Literal' ? value.value : undefined;
    if (name === null || !isOptionValue(literal)) return 'unread';
    options[name] = literal;
  }
  return options;
}

function isOptionValue(value: unknown): value is OptionValue {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

/** The function `value` is, or the one the file declares at its top level under its name. */
function functionOf(value: Node, program: Program): FunctionLike | null {
  if (value.type === 'ArrowFunctionExpression' || value.type === 'FunctionExpression') return value;
  if (value.type !== 'Identifier') return null;
  for (const statement of program.body) {
    const declaration =
      statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type === 'FunctionDeclaration' && declaration.id?.name === value.name) {
      return declaration;
    }
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const { id, init } of declaration.declarations) {
      if (id.type !== 'Identifier' || id.name !== value.name || !init) continue;
      const fn = bare(init);
      return fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression' ? fn : null;
    }
  }
  return null;
}

function usesOf(fn: FunctionLike): UsesRead {
  const [first] = fn.params;
  if (!first) return { uses: [] };
  const pattern = first.type === 'AssignmentPattern' ? first.left : first;
  if (pattern.type !== 'ObjectPattern')
    return { unread: 'its first parameter is not destructured' };
  const uses: string[] = [];
  for (const property of pattern.properties) {
    if (property.type === 'RestElement')
      return { unread: 'its first parameter has a rest element' };
    const name = keyName(property);
    if (name !== null) uses.push(name);
  }
  return { uses };
}

/** A property's name, where a computed one is a literal. */
function keyName({ key, computed }: { key: PropertyKey; computed: boolean }): string | null {
  if (key.type === 'Identifier' && !computed) return key.name;
  return key.type === 'Literal' ? String(key.value) : null;
}

/** The expression inside parentheses and TypeScript's assertions. */
function bare(node: Node): Node {
  switch (node.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
      return bare(node.expression);
    default:
      return node;
  }
}
