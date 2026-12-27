// The title tokens of a Vitest title: `$name`, Vitest's own placeholder, matched as Vitest's
// formatTitle matches it.
import type { TitlePiece } from './capture.ts';

const TITLE_TOKEN = /\$([$\p{ID_Continue}.]+)/gu;

/** A Vitest title as a template's pieces: each `$name` in its text a substitution too. */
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
    const [substitution, name = ''] = match;
    literal(match.index);
    // Vitest reads a dot right after a key as a property path.
    pieces.push({
      substitution,
      shape: { kind: name.includes('.') ? 'path' : 'name', text: name },
    });
    last = match.index + substitution.length;
  }
  literal();
  return pieces;
}
