// The Markdown a glossary is written in. Spans port pytest-given's markdown/spans.py, which reads
// the inline subset itself (underscores never format); blocks read markdown-it's tokens, as
// pytest-given's markdown/blocks.py reads markdown-it-py's.
import { createRequire } from 'node:module';
import type markdownit from 'markdown-it';
import type { MarkdownIt, StateBlock, Token } from 'markdown-it';
import { invariant } from '../errors.ts';

export type InlineSpan =
  | { kind: 'plain'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'emphasis'; strong: boolean; content: { kind: 'plain' | 'code'; text: string }[] };

export interface LocatedSpan {
  span: InlineSpan;
  start: number;
  end: number;
}

/** Each span of plain text, code, or bold or italic holding only those, with its place in `text`. */
export function locatedSpans(text: string): LocatedSpan[] {
  if (!text.includes('*') && !text.includes('`')) return locatedPlain(text, 0, text.length);
  const padded = ` ${text} `;
  const out: LocatedSpan[] = [];
  const pattern = new RegExp(SPAN.source, SPAN.flags);
  pattern.lastIndex = 1;
  let end = 0;
  for (let match = pattern.exec(padded); match; match = pattern.exec(padded)) {
    const start = match.index - 1;
    out.push(...locatedPlain(text, end, start));
    end = match.index + match[0].length - 1;
    const [, code, strong, italic] = match;
    if (code !== undefined)
      out.push({ span: { kind: 'code', text: code.slice(1, -1) }, start, end });
    else {
      const inner = strong ?? italic ?? '';
      out.push({
        span: { kind: 'emphasis', strong: strong !== undefined, content: codeSpans(inner) },
        start,
        end,
      });
    }
  }
  out.push(...locatedPlain(text, end, text.length));
  return out;
}

/** `text` with its markers unwrapped, its code spans dropped unless `code`. */
export function unwrappedText(text: string, { code = true }: { code?: boolean } = {}): string {
  return locatedSpans(text)
    .map(({ span }) => spanText(span, code))
    .join('');
}

export function spanText(span: InlineSpan, code = true): string {
  if (span.kind === 'code') return code ? span.text : '';
  if (span.kind === 'plain') return span.text;
  return span.content.map((part) => (part.kind === 'code' && !code ? '' : part.text)).join('');
}

export interface Heading {
  kind: 'heading';
  level: number;
  text: string;
  line: number;
}

export interface Paragraph {
  kind: 'paragraph';
  /** The paragraph's lines, without their indentation. */
  lines: string[];
  line: number;
}

export interface TableRow {
  cells: string[];
  line: number;
}

export interface Table {
  kind: 'table';
  header: TableRow;
  rows: TableRow[];
}

export interface DocumentBlock {
  block: Heading | Paragraph | Table;
  /** Outside any list or block quote. */
  topLevel: boolean;
}

/** The headings, paragraphs and tables of a document, in document order. */
export function documentBlocks(source: string): DocumentBlock[] {
  const lines = source.split(/\r?\n/);
  const tokens = blockParser().parse(source, {});
  const blocks: DocumentBlock[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token?.map) continue;
    const topLevel = token.level === 0;
    const line = token.map[0] + 1;
    if (token.type === 'heading_open') {
      // A setext heading may span lines, which read as one, as in a paragraph.
      const content = tokens[i + 1]?.content ?? '';
      const text = content
        .split('\n')
        .map((l) => l.trim())
        .join(' ');
      blocks.push({
        block: { kind: 'heading', level: Number(token.tag.slice(1)), text, line },
        topLevel,
      });
    } else if (token.type === 'paragraph_open') {
      const content = tokens[i + 1]?.content ?? '';
      blocks.push({
        block: { kind: 'paragraph', lines: content.split('\n').map((l) => l.trimStart()), line },
        topLevel,
      });
    } else if (token.type === 'table_open') {
      const rows: TableRow[] = [];
      for (let j = i + 1; j < tokens.length && tokens[j]?.type !== 'table_close'; j++) {
        const row = tokens[j];
        if (row?.type !== 'tr_open' || !row.map) continue;
        const raw = (lines[row.map[0]] ?? '').slice(rowColumns.get(row) ?? 0);
        rows.push({
          cells: tableCellSpans(raw).map(([a, b]) => cellContent(raw.slice(a, b))),
          line: row.map[0] + 1,
        });
      }
      const [header, ...body] = rows;
      if (header) blocks.push({ block: { kind: 'table', header, rows: body }, topLevel });
    }
  }
  return blocks;
}

// A lone backtick, never one of a run, so no two code spans touch.
const CODE_SPAN = '(?<!`)`[^`]+`(?!`)';
// A letter or digit; CommonMark counts `_` as punctuation.
const ALNUM = '[\\p{L}\\p{N}]';

/** `marker` is a pattern, its asterisks escaped. */
function emphasis(marker: string, content: string): string {
  const opener = `(?<!\\*)(?:(?<!${ALNUM})${marker}(?=[^\\s*])|${marker}(?=${ALNUM}))`;
  const closer = `(?:(?<=${ALNUM})${marker}|(?<=[^\\s*])${marker}(?!${ALNUM}))(?!\\*)`;
  const unmarked = `${CODE_SPAN}|[^*\`]|(?!${CODE_SPAN})\``;
  return `${opener}((?:${unmarked}|${content})+?)${closer}`;
}

// Bold content may hold a lone `*`; either may hold a marker between spaces.
const SPAN = new RegExp(
  `(${CODE_SPAN})|${emphasis('\\*\\*', '(?<!\\*)\\*(?!\\*)|(?<=\\s)\\*\\*(?=\\s)')}|${emphasis('\\*', '(?<=\\s)\\*(?=\\s)')}`,
  'gsu',
);

function codeSpans(text: string): { kind: 'plain' | 'code'; text: string }[] {
  const spans: { kind: 'plain' | 'code'; text: string }[] = [];
  let end = 0;
  for (const match of text.matchAll(new RegExp(CODE_SPAN, 'gu'))) {
    if (match.index > end) spans.push({ kind: 'plain', text: text.slice(end, match.index) });
    spans.push({ kind: 'code', text: match[0].slice(1, -1) });
    end = match.index + match[0].length;
  }
  if (end < text.length) spans.push({ kind: 'plain', text: text.slice(end) });
  return spans;
}

function locatedPlain(text: string, start: number, end: number): LocatedSpan[] {
  return end > start ? [{ span: { kind: 'plain', text: text.slice(start, end) }, start, end }] : [];
}

let parser: MarkdownIt | undefined;

type RuleBlock = (state: StateBlock, start: number, end: number, silent: boolean) => boolean;

// Where each table row's text starts in its line, past any block quote and list markers.
const rowColumns = new WeakMap<Token, number>();

// Required on first use, not imported: every test file loads this module for its spans, and
// markdown-it takes tens of milliseconds to load where only a Markdown glossary needs it.
function blockParser(): MarkdownIt {
  if (!parser) {
    const Parser = createRequire(import.meta.url)('markdown-it') as typeof markdownit;
    parser = new Parser('commonmark').enable('table');
    const table = parser.block.ruler.getRules('').find((rule) => rule.name === 'table');
    invariant(table, 'markdown-it has no table rule.');
    parser.block.ruler.at('table', recordingRowColumns(table));
  }
  return parser;
}

/**
 * markdown-it's `table` rule, recording on each row the column its text starts at: markdown-it knows it while the
 * rule runs, but its tokens do not say. pytest-given's blocks.py records it the same way.
 */
function recordingRowColumns(table: RuleBlock): RuleBlock {
  return (state, start, end, silent) => {
    const made = state.tokens.length;
    const matched = table(state, start, end, silent);
    if (matched && !silent) {
      for (const token of state.tokens.slice(made)) {
        if (token.type === 'tr_open' && token.map)
          rowColumns.set(token, column(state, token.map[0]));
      }
    }
    return matched;
  };
}

// Normalizing the source rewrites line breaks, and NULs one for one, so a column within a line
// of it is one in the source line too.
function column(state: StateBlock, line: number): number {
  const textStart = (state.bMarks[line] ?? 0) + (state.tShift[line] ?? 0);
  return textStart - (state.src.lastIndexOf('\n', textStart - 1) + 1);
}

/** Each cell's span in a GFM table row, its outer pipes left out; `\|` belongs to its cell. */
function tableCellSpans(row: string): [number, number][] {
  const pipes: number[] = [];
  for (let i = 0; i < row.length; i++) if (row[i] === '|' && row[i - 1] !== '\\') pipes.push(i);
  const edges = [-1, ...pipes, row.length];
  let spans = edges.slice(1).map((right, i): [number, number] => [(edges[i] ?? -1) + 1, right]);
  const first = spans[0];
  if (first && !row.slice(0, first[1]).trim()) spans = spans.slice(1);
  const last = spans.at(-1);
  if (last && !row.slice(last[0]).trim()) spans = spans.slice(0, -1);
  return spans;
}

function cellContent(text: string): string {
  return text.replaceAll('\\|', '|').replaceAll('\0', '�').trim();
}
