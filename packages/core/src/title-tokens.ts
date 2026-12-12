// The tokens a title's text holds. `{{` and `}}` are braces, `$name` is Vitest's own placeholder,
// matched as Vitest's formatTitle matches it, `{name:a|b}` words a Boolean, and `{@Term}`,
// `{@Term.l}`, `{@Term.s}` and `{@Term:other form}` are term refs.
import type { SubstitutionShape, TitlePiece } from './capture.ts';

export const TITLE_TOKEN =
  /\{\{|\}\}|\$([$\p{ID_Continue}.]+)|\{([$_\p{ID_Start}][$\p{ID_Continue}]*):([^{}|]*)\|([^{}|]*)\}|\{@([^{}:.]+)((?:\.[ls])*)(?::([^{}]*))?\}/gu;

/**
 * A Vitest title as a template's pieces: each `$name` and `{name:a|b}` a substitution, since Vitest
 * fills the one and Given.js words the other. Braces and term refs stay text.
 */
export function withPlaceholders(pieces: TitlePiece[]): TitlePiece[] {
  return pieces.flatMap((piece) => ('literal' in piece ? placeholdersIn(piece.literal) : [piece]));
}

function placeholdersIn(text: string): TitlePiece[] {
  const pieces: TitlePiece[] = [];
  const literal = (end?: number) => {
    const value = text.slice(last, end);
    if (value) pieces.push({ literal: value });
  };
  let last = 0;
  for (const match of text.matchAll(TITLE_TOKEN)) {
    const shape = placeholderShape(match);
    if (!shape) continue;
    literal(match.index);
    pieces.push({ substitution: match[0], shape });
    last = match.index + match[0].length;
  }
  literal();
  return pieces;
}

function placeholderShape(match: RegExpExecArray): SubstitutionShape | null {
  const [, name, phrase, whenTrue = '', whenFalse = ''] = match;
  // Vitest reads a dot right after a key as a property path.
  if (name !== undefined) return { kind: name.includes('.') ? 'path' : 'name', text: name };
  if (phrase === undefined) return null;
  return { kind: 'phrase', name: phrase, whenTrue: whenTrue.trim(), whenFalse: whenFalse.trim() };
}
