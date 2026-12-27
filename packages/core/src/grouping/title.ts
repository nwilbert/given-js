import { piecesText, rowKeyOf, type SubstitutionShape, type TitlePiece } from '../capture.ts';
import type { Phrases } from '../schema.ts';
import { spanRefusal } from '../markdown/spans.ts';
import { GroupingError } from './errors.ts';
import type { ShownPiece } from './title-terms.ts';

interface LiteralPart {
  kind: 'literal';
  value: string;
}
interface TermPart {
  kind: 'term';
  name: string;
  display: string;
}
interface SlotPart {
  kind: 'slot';
  /** The slot as the title writes it. */
  token: string;
  name: string;
  phrases: Phrases | null;
}
export type TitlePart = LiteralPart | SlotPart | TermPart;

/** A grouped scenario's declared title, each substitution a slot for its row key's column. */
export function parseTitle(pieces: TitlePiece[], rowKeys: string[]): TitlePart[] {
  const title = piecesText(pieces);
  return partsOf(pieces, (piece): TitlePart =>
    'shape' in piece
      ? substitutionSlot(piece.substitution, piece.shape, title, rowKeys)
      : shownPart(piece),
  );
}

/** A title one scenario shows: a plain test's, or a case's as the runner formatted it. */
export function shownParts(pieces: ShownPiece[]): TitlePart[] {
  return partsOf(pieces, shownPart);
}

function substitutionSlot(
  substitution: string,
  shape: SubstitutionShape,
  title: string,
  rowKeys: string[],
): SlotPart {
  const where = `${substitution} in the title "${title}"`;
  if (shape.kind === 'path') {
    throw new GroupingError(
      `${where} reads a property path, as Vitest reads a dot right after a key, and a column of the parameter table holds one row key. Name the key alone, or give the value a row key of its own.`,
    );
  }
  const name = rowKeyOf(shape);
  if (name === null || !rowKeys.includes(name)) {
    throw new GroupingError(
      `${where} names no row key (${rowKeys.join(', ')}). A title's substitution is a row key as a bare name, a conditional on one that words a Boolean, or a term handle.`,
    );
  }
  const phrases =
    shape.kind === 'phrase'
      ? differing(substitution, { true: shape.whenTrue, false: shape.whenFalse })
      : null;
  return { kind: 'slot', token: substitution, name, phrases };
}

function shownPart(piece: ShownPiece): LiteralPart | TermPart {
  if ('literal' in piece) return { kind: 'literal', value: piece.literal };
  return { kind: 'term', name: piece.term.name, display: piece.term.display };
}

/** The pieces' parts, once no Markdown span holds a substitution; adjacent text is one part. */
function partsOf<P extends TitlePiece>(pieces: P[], partOf: (piece: P) => TitlePart): TitlePart[] {
  const refusal = spanRefusal(`the title "${piecesText(pieces)}"`, pieces);
  if (refusal) throw new GroupingError(refusal);
  const parts: TitlePart[] = [];
  for (const part of pieces.map(partOf)) {
    const before = parts.at(-1);
    if (part.kind !== 'literal') parts.push(part);
    else if (before?.kind === 'literal') before.value += part.value;
    else if (part.value) parts.push(part);
  }
  return parts;
}

function differing(token: string, phrases: Phrases): Phrases {
  if (phrases.true === phrases.false) {
    throw new GroupingError(
      `${token} words true and false the same, so the title would say the same thing in every row. Word them differently.`,
    );
  }
  return phrases;
}
