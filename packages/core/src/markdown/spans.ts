// Markdown is read within each literal alone, so a span whose markers sit on either side of a substitution
// renders its markers as written. pytest-given refuses it (model/narration.py's spanned_part), and
// so does Given.js, in step text, a helper's text and a scenario's title.
import { locatedSpans } from './markdown.ts';

type SpanKind = 'a code span' | 'bold' | 'italics';

/** A piece of text: its literal text, or a substitution shown as written. */
export type TextPiece = { literal: string } | { substitution: string };

/** The refusal for the first span that would hold a substitution, or null. */
export function spanRefusal(subject: string, pieces: readonly TextPiece[]): string | null {
  const spanned = spannedSubstitution(pieces);
  if (!spanned) return null;
  return (
    `${subject} puts ${spanned.substitution} in ${spanned.kind}, but Markdown is read only in ` +
    'the text around a value, placeholder or term ref, so that span would not render. Keep the ' +
    'span within the text beside it, or drop its markers.'
  );
}

// What every substitution reads as, so whether a span holds one never depends on a value only a run knows.
const STAND_IN = 'x';

function spannedSubstitution(
  pieces: readonly TextPiece[],
): { kind: SpanKind; substitution: string } | null {
  let whole = '';
  const held: { at: number; substitution: string }[] = [];
  for (const piece of pieces) {
    if ('literal' in piece) whole += piece.literal;
    else {
      held.push({ at: whole.length, substitution: piece.substitution });
      whole += STAND_IN;
    }
  }
  for (const { span, start, end } of locatedSpans(whole)) {
    if (span.kind === 'plain') continue;
    const inside = held.find(({ at }) => at >= start && at < end);
    if (inside) {
      const kind = span.kind === 'code' ? 'a code span' : span.strong ? 'bold' : 'italics';
      return { kind, substitution: inside.substitution };
    }
  }
  return null;
}
