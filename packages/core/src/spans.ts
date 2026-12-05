// Markdown is read within each literal alone, so a span whose markers sit on either side of a hole
// renders its markers as written. pytest-given refuses it (model/narration.py's spanned_part), and
// so does Given.js, in step text, a helper's text and a scenario's title.
import { GivenError } from './errors.ts';
import { locatedSpans } from './glossary/markdown.ts';

export type SpanKind = 'a code span' | 'bold' | 'italics';

/** A piece of text: its literal text, or a hole shown as written. */
export type TextPiece = { literal: string } | { hole: string };

/** The refusal for the first span that would hold a hole, or null. */
export function spanRefusal(subject: string, pieces: readonly TextPiece[]): string | null {
  const spanned = spannedHole(pieces);
  if (!spanned) return null;
  return (
    `Given.js: ${subject} puts ${spanned.hole} in ${spanned.kind}, but Markdown is read only in ` +
    'the text around a value, placeholder or term ref, so that span would not render. Keep the ' +
    'span within the text beside it, or drop its markers.'
  );
}

/** Throws the refusal, if any, as a GivenError. */
export function refuseSpans(subject: string, pieces: readonly TextPiece[]): void {
  const refusal = spanRefusal(subject, pieces);
  if (refusal) throw new GivenError(refusal);
}

// What every hole reads as, so whether a span holds one never depends on a value only a run knows.
const STAND_IN = 'x';

function spannedHole(pieces: readonly TextPiece[]): { kind: SpanKind; hole: string } | null {
  let whole = '';
  const held: { at: number; hole: string }[] = [];
  for (const piece of pieces) {
    if ('literal' in piece) whole += piece.literal;
    else {
      held.push({ at: whole.length, hole: piece.hole });
      whole += STAND_IN;
    }
  }
  for (const { span, start, end } of locatedSpans(whole)) {
    if (span.kind === 'plain') continue;
    const inside = held.find(({ at }) => at >= start && at < end);
    if (inside) {
      const kind = span.kind === 'code' ? 'a code span' : span.strong ? 'bold' : 'italics';
      return { kind, hole: inside.hole };
    }
  }
  return null;
}
