import { piecesText, type SubstitutionShape, type TitlePiece } from '../capture.ts';
import { lForm, sForm } from '../glossary/text.ts';
import type { Phrases } from '../schema.ts';
import { spanRefusal } from '../markdown/spans.ts';
import { TITLE_TOKEN } from '../title-tokens.ts';
import { GroupingError } from './errors.ts';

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

/**
 * A grouped scenario's declared title. Its text holds braces and term refs, and a placeholder only as
 * text: a runner that fills one hands it as a substitution, as Vitest's are read.
 */
export function parseTitle(pieces: TitlePiece[], rowKeys: string[]): TitlePart[] {
  const title = piecesText(pieces);
  const text = (token: string): LiteralPart => ({ kind: 'literal', value: token });
  return partsOf(
    title,
    pieces.flatMap((piece): Piece<SlotPart | LiteralPart>[] =>
      'literal' in piece
        ? tokensOf(piece.literal, text)
        : [
            {
              piece: { substitution: piece.substitution },
              part: substitutionSlot(piece.substitution, piece.shape, title, rowKeys),
            },
          ],
    ),
  );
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
  const name = shape.kind === 'phrase' ? shape.name : shape.kind === 'name' ? shape.text : null;
  if (name === null) {
    throw new GroupingError(
      `${where} names no row key (${rowKeys.join(', ')}). A title's substitution is a row key as a bare name, or a conditional on one that words a Boolean; a title writes a term ref as {@Term}.`,
    );
  }
  if (!rowKeys.includes(name)) {
    throw new GroupingError(`${where} names no row key (${rowKeys.join(', ')}).`);
  }
  const phrases =
    shape.kind === 'phrase'
      ? differing(substitution, { true: shape.whenTrue, false: shape.whenFalse })
      : null;
  return { kind: 'slot', token: substitution, name, phrases };
}

/**
 * A title one scenario shows: a plain test's, or a case's as the runner formatted it. Term tokens
 * become term refs and a phrase token reads the case's Boolean; anything else stays as written.
 * `phrases` holds both phrases of each phrase token read, which the parts show one of.
 */
export function parseShownTitle(
  title: string,
  cells: Record<string, string | boolean> | null,
): { parts: (LiteralPart | TermPart)[]; phrases: Phrases[] } {
  const phrases: Phrases[] = [];
  const parts = tokenize(title, (token, match) => {
    const [, , phraseName, whenTrue, whenFalse] = match;
    const value = phraseName === undefined ? undefined : cells?.[phraseName];
    if (typeof value !== 'boolean') return { kind: 'literal', value: token };
    const both = phrasesOf(token, whenTrue, whenFalse);
    phrases.push(both);
    return { kind: 'literal', value: value ? both.true : both.false };
  });
  return { parts, phrases };
}

/** One stretch of a title: text as it reads, or a token that becomes a part of its own. */
type Piece<P> =
  { piece: { literal: string } } | { piece: { substitution: string }; part: P | TermPart };

function tokenize<P extends LiteralPart | SlotPart>(
  title: string,
  slot: (token: string, match: RegExpExecArray) => P,
): (P | LiteralPart | TermPart)[] {
  return partsOf(title, tokensOf(title, slot));
}

function tokensOf<P extends LiteralPart | SlotPart>(
  title: string,
  slot: (token: string, match: RegExpExecArray) => P,
): Piece<P>[] {
  const pieces: Piece<P>[] = [];
  let last = 0;
  for (const match of title.matchAll(TITLE_TOKEN)) {
    pieces.push({ piece: { literal: title.slice(last, match.index) } });
    last = match.index + match[0].length;
    pieces.push(pieceOf(match, slot));
  }
  pieces.push({ piece: { literal: title.slice(last) } });
  return pieces;
}

/** The title's parts, once no Markdown span holds one of its tokens. */
function partsOf<P>(title: string, pieces: Piece<P>[]): (P | LiteralPart | TermPart)[] {
  const refusal = spanRefusal(
    `the title "${title}"`,
    pieces.map((p) => p.piece),
  );
  if (refusal) throw new GroupingError(refusal);
  return joinedParts(pieces);
}

function pieceOf<P extends LiteralPart | SlotPart>(
  match: RegExpExecArray,
  slot: (token: string, match: RegExpExecArray) => P,
): Piece<P> {
  const [token, , , , , termName] = match;
  if (token === '{{' || token === '}}') return { piece: { literal: token.charAt(0) } };
  if (termName !== undefined) {
    const name = termName.trim();
    const display = termDisplay(name, match[6] ?? '', match[7]);
    return { piece: { substitution: token }, part: { kind: 'term', name, display } };
  }
  const part = slot(token, match);
  return part.kind === 'literal'
    ? { piece: { literal: part.value } }
    : { piece: { substitution: token }, part };
}

/** The pieces' parts, adjacent text joined into one literal part. */
function joinedParts<P>(pieces: Piece<P>[]): (P | LiteralPart | TermPart)[] {
  const parts: (P | LiteralPart | TermPart)[] = [];
  let literal = '';
  for (const p of pieces) {
    if (!('part' in p)) {
      literal += p.piece.literal;
      continue;
    }
    if (literal) parts.push({ kind: 'literal', value: literal });
    literal = '';
    parts.push(p.part);
  }
  if (literal) parts.push({ kind: 'literal', value: literal });
  return parts;
}

function termDisplay(name: string, forms: string, other: string | undefined): string {
  if (other !== undefined) return other.trim();
  let display = name;
  for (const form of forms.split('.').slice(1))
    display = form === 'l' ? lForm(display) : sForm(display);
  return display;
}

function phrasesOf(token: string, whenTrue = '', whenFalse = ''): Phrases {
  return differing(token, { true: whenTrue.trim(), false: whenFalse.trim() });
}

function differing(token: string, phrases: Phrases): Phrases {
  if (phrases.true === phrases.false) {
    throw new GroupingError(
      `${token} words true and false the same, so the title would say the same thing in every row. Word them differently.`,
    );
  }
  return phrases;
}
