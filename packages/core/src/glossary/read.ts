// A Markdown glossary read into the report's terms: ports of pytest-given's
// capture/markdown_glossary.py, capture/file_glossary.py and capture/definition_refs.py.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GivenError } from '../errors.ts';
import { relPath } from '../paths.ts';
import type { Definition, Glossary, GlossaryTerm, TermKind } from '../schema.ts';
import type { WorkerGlossary } from '../settings.ts';
import {
  type DocumentBlock,
  documentBlocks,
  type Heading,
  type InlineSpan,
  locatedSpans,
  spanText,
  unwrappedText,
} from '../markdown/markdown.ts';
import { checkAvoidedNames, requiredAvoidedWord } from './avoid.ts';
import { derivedId, nameKey, nameKeys } from './text.ts';

type ColumnSpec = string | number;

export interface GlossaryOptions {
  /** The Markdown file: absolute, or relative to the root `readGlossary` is given. */
  file: string;
  format: 'table' | 'paragraph';
  termColumn?: ColumnSpec;
  definitionColumn?: ColumnSpec;
  kindColumn?: ColumnSpec;
  avoidColumn?: ColumnSpec;
  /** The module of term handles to generate, a .ts, .mts, .js or .mjs path; none by default. */
  generate?: string;
  /** The name of the object the generated module exports; `Pg` by default. */
  handle?: string;
}

interface Row {
  term: string;
  definition: string;
  kind: string | null;
  line: number;
  section: string | null;
  avoid: string[];
}

/**
 * Reads the glossary for the workers. A refusal is kept, not thrown: it fails the steps that name
 * a term, as reading the glossary in each worker would.
 */
export function readWorkerGlossary(options: GlossaryOptions, root: string): WorkerGlossary {
  try {
    return { file: options.file, glossary: readGlossary(options, root) };
  } catch (error) {
    if (!(error instanceof GivenError)) throw error;
    return { file: options.file, unreadable: error.message };
  }
}

export function readGlossary(options: GlossaryOptions, root: string): Glossary {
  const path = resolve(root, options.file);
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as { code?: string }).code;
    throw new GivenError(
      code === 'ENOENT'
        ? `glossary file not found: ${path}.`
        : `cannot read glossary file ${path}: ${String(error)}`,
    );
  }
  let rows: Row[];
  try {
    rows = options.format === 'table' ? tableRows(text, options) : paragraphRows(text);
  } catch (error) {
    throw new GivenError(`${path}: ${(error as Error).message}`);
  }
  const relpath = relPath(root, path);
  const terms: GlossaryTerm[] = [];
  const ids = new Set<string>();
  for (const row of rows) {
    const where = `${path}:${String(row.line)}: `;
    const id = requiredId(row.term, where);
    if (ids.has(id)) {
      throw new GivenError(
        `${where}term '${row.term}' (id '${id}') conflicts with an earlier row.`,
      );
    }
    ids.add(id);
    for (const entry of row.avoid) requiredAvoidedWord(entry, where);
    const definition = row.definition.trim();
    terms.push({
      id,
      kind: kindOf(row.kind, where),
      canonical: row.term,
      definition: definition ? { text: definition, parts: [] } : null,
      source: { relpath, line: row.line },
      section: row.section,
      avoid: [...new Set(row.avoid)],
    });
  }
  checkAvoidedNames(terms, (term) => `${path}:${String(term.source?.line ?? '')}: `);
  return withResolvedDefinitions({ terms });
}

/** A term's ID, or the run fails: `where`, empty or ending in a space, prefixes the message. */
export function requiredId(name: string, where: string): string {
  const id = derivedId(name);
  if (id === null) {
    throw new GivenError(
      `${where}derived id is empty for '${name}'; provide a name with at least one ASCII alphanumeric character.`,
    );
  }
  return id;
}

/** Each definition's term refs resolved, once every term exists: one may name a later term. */
export function withResolvedDefinitions(glossary: Glossary): Glossary {
  for (const term of glossary.terms)
    if (term.definition) term.definition = resolvedDefinition(term.definition.text, glossary);
  return glossary;
}

/** The term a name spells: its canonical name or S-form, in any case. */
export function resolveName(glossary: Glossary, name: string): GlossaryTerm | null {
  let byKey = termsByKey.get(glossary);
  if (!byKey) {
    byKey = new Map();
    for (const term of glossary.terms) {
      for (const key of nameKeys(term.canonical)) if (!byKey.has(key)) byKey.set(key, term);
    }
    termsByKey.set(glossary, byKey);
  }
  return byKey.get(nameKey(name)) ?? null;
}

/** A bold span's text, if it could be a definition ref: one holding a code span formats a word. */
export function definitionRefText(span: InlineSpan): string | null {
  if (span.kind !== 'emphasis' || !span.strong) return null;
  if (span.content.some((part) => part.kind !== 'plain')) return null;
  return spanText(span);
}

// Every step's term ref resolves through here.
const termsByKey = new WeakMap<Glossary, Map<string, GlossaryTerm>>();

/** Bold spans of plain text that name a term become term refs; the rest stays literal. */
function resolvedDefinition(text: string, glossary: Glossary): Definition {
  const parts: Definition['parts'] = [];
  let end = 0;
  for (const { span, start, end: stop } of locatedSpans(text)) {
    const display = definitionRefText(span);
    if (display === null) continue;
    const target = resolveName(glossary, display);
    if (!target) continue;
    if (end < start) parts.push({ value: text.slice(end, start) });
    parts.push({ term_id: target.id, display });
    end = stop;
  }
  if (end < text.length) parts.push({ value: text.slice(end) });
  return { text, parts };
}

const KIND_ALIASES = new Map<string, TermKind>([
  ['actor', 'actor'],
  ['object', 'object'],
  ['work object', 'object'],
  ['work_object', 'object'],
  ['activity', 'activity'],
]);

function kindOf(raw: string | null, where: string): TermKind | null {
  if (raw === null) return null;
  const kind = KIND_ALIASES.get(raw.toLowerCase());
  if (!kind) {
    throw new GivenError(
      `${where}unrecognized kind '${raw}'; expected one of 'actor', 'object'/'work object', 'activity'.`,
    );
  }
  return kind;
}

function tableRows(text: string, options: GlossaryOptions): Row[] {
  const termColumn = options.termColumn ?? 0;
  const definitionColumn = options.definitionColumn ?? 1;
  const specs = [termColumn, definitionColumn, options.kindColumn, options.avoidColumn].filter(
    (s): s is ColumnSpec => s !== undefined,
  );
  const blocks = documentBlocks(text);
  const title = titleLevel(blocks);
  const rows: Row[] = [];
  let sawTable = false;
  let section: string | null = null;
  for (const { block, topLevel } of blocks) {
    if (block.kind === 'heading') {
      if (topLevel) section = headingSection(block, title, new Set());
      continue;
    }
    if (block.kind !== 'table') continue;
    const header = block.header.cells;
    if (addressesAnotherTable(specs, header)) continue;
    sawTable = true;
    const termIdx = resolveColumn(termColumn, header);
    const definitionIdx = resolveColumn(definitionColumn, header);
    const kindIdx =
      options.kindColumn === undefined ? null : resolveColumn(options.kindColumn, header);
    const avoidIdx =
      options.avoidColumn === undefined ? null : resolveColumn(options.avoidColumn, header);
    for (const row of block.rows) {
      const cell = (index: number) => row.cells[index] ?? '';
      const kind = kindIdx === null ? '' : unwrappedText(cell(kindIdx)).trim();
      rows.push({
        term: unwrappedText(cell(termIdx)).trim(),
        definition: cell(definitionIdx),
        kind: kind || null,
        line: row.line,
        section,
        avoid: avoidIdx === null ? [] : splitAvoid(cell(avoidIdx)),
      });
    }
  }
  if (rows.length === 0) {
    throw new Error(
      sawTable
        ? "the glossary file's Markdown table has no data rows."
        : 'found no Markdown pipe table in the glossary file (a table needs a header row followed by a |---|---| separator row).',
    );
  }
  return rows;
}

// A line starting with a bold span closed right before a colon.
const TERM_LINE = /^\*\*([^*\n]+)\*\*:/;
const AVOID_LINE = /^[_*]avoid[_*]\s*:/i;
const HARD_BREAK = /(?:(?<!\\)(?:\\\\)*\\| {2,})$/;
const ENDS_IN_BR = /<br\s*\/?\s*>$/i;
const TERM_HOLDERS = new Set(['language', 'terms']);
const SKIPPED_SECTIONS = new Set(['relationships', 'flagged ambiguities']);

function paragraphRows(text: string): Row[] {
  const blocks = documentBlocks(text);
  const title = titleLevel(blocks);
  const rows: Row[] = [];
  let section: string | null = null;
  let skipLevel: number | null = null;
  for (const { block, topLevel } of blocks) {
    if (!topLevel) continue;
    if (block.kind === 'heading') {
      if (skipLevel !== null && block.level > skipLevel) continue;
      const skipped = SKIPPED_SECTIONS.has(unwrappedText(block.text).trim().toLowerCase());
      skipLevel = skipped ? block.level : null;
      section = headingSection(block, title, TERM_HOLDERS);
    } else if (block.kind === 'paragraph' && skipLevel === null) {
      rows.push(...termRows(block.lines, block.line, section));
    }
  }
  if (rows.length === 0) {
    throw new Error(
      'found no `**Term**:` line in the glossary file (a term line starts with the term in bold followed directly by a colon).',
    );
  }
  return rows;
}

function termRows(lines: string[], firstLine: number, section: string | null): Row[] {
  const starts = lines.flatMap((line, i) => (TERM_LINE.test(line) ? [i] : []));
  return starts.map((start, n) => {
    const end = starts[n + 1] ?? lines.length;
    const own = lines.slice(start, end);
    const match = TERM_LINE.exec(own[0] ?? '');
    own[0] = (own[0] ?? '').slice(match?.[0].length ?? 0);
    let avoid: string[] = [];
    for (let i = 1; i < own.length; i++) {
      const avoidLine = AVOID_LINE.exec(own[i] ?? '');
      if (avoidLine) {
        const rest = [(own[i] ?? '').slice(avoidLine[0].length), ...own.slice(i + 1)];
        avoid = splitAvoid(rest.map((l) => l.trim()).join(' '));
        own.splice(i);
        break;
      }
    }
    return {
      term: unwrappedText(match?.[1] ?? '').trim(),
      definition: fold(own, start + own.length === lines.length),
      kind: null,
      line: firstLine + start,
      section,
      avoid,
    };
  });
}

/** Definition lines as one line: a soft break read as a space, a hard break stored as `<br>`. */
function fold(lines: string[], endsParagraph: boolean): string {
  let folded = '';
  let separator = '';
  lines.forEach((line, index) => {
    const breaks = index < lines.length - 1 || !endsParagraph;
    const hard = breaks && HARD_BREAK.test(line);
    const content = (hard && line.endsWith('\\') ? line.slice(0, -1) : line).trim();
    if (!content) {
      if (hard && folded) separator = `${separator.replace(/ $/, '')}<br>`;
      return;
    }
    folded += separator + content;
    separator = hard ? '<br>' : ENDS_IN_BR.test(content) ? '' : ' ';
  });
  return folded;
}

/** The text split on commas outside parentheses, entries stripped and empty ones dropped. */
function splitAvoid(text: string): string[] {
  const entries: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(depth - 1, 0);
    else if (char === ',' && depth === 0) {
      entries.push(text.slice(start, index));
      start = index + 1;
    }
  }
  entries.push(text.slice(start));
  return entries.map((e) => e.trim()).filter(Boolean);
}

function headingSection(
  heading: Heading,
  title: number | null,
  holders: Set<string>,
): string | null {
  if (heading.level === title) return null;
  const name = unwrappedText(heading.text).trim();
  return !name || holders.has(name.toLowerCase()) ? null : name;
}

/** 1 when exactly one top-level heading has level 1, the file's title. */
function titleLevel(blocks: DocumentBlock[]): number | null {
  const titles = blocks.filter(
    (b) => b.topLevel && b.block.kind === 'heading' && b.block.level === 1,
  );
  return titles.length === 1 ? 1 : null;
}

/** A table whose header names none of the named columns belongs to somebody else. */
function addressesAnotherTable(specs: ColumnSpec[], header: string[]): boolean {
  const named = specs.filter((s): s is string => typeof s === 'string');
  if (named.length !== specs.length) return false;
  const lowered = new Set(header.map((cell) => cell.toLowerCase()));
  return !named.some((name) => lowered.has(name.toLowerCase()));
}

function resolveColumn(spec: ColumnSpec, header: string[]): number {
  if (typeof spec === 'number') {
    if (spec >= 0 && spec < header.length) return spec;
    throw new Error(
      `column index ${String(spec)} is out of range for a table with ${String(header.length)} column(s): ${JSON.stringify(header)}.`,
    );
  }
  const index = header.map((cell) => cell.toLowerCase()).indexOf(spec.toLowerCase());
  if (index < 0)
    throw new Error(`column '${spec}' not found in table header ${JSON.stringify(header)}.`);
  return index;
}
