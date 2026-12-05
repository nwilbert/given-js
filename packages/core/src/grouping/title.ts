import { lForm, sForm } from '../glossary/text.ts';
import type { Phrases } from '../schema.ts';
import { spanRefusal, type TextPiece } from '../markdown/spans.ts';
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
  name: string;
  phrases: Phrases | null;
}
export type TitlePart = LiteralPart | SlotPart | TermPart;

// `{{` and `}}` are braces, `$name` is Vitest's own placeholder, `{name:a|b}` words a Boolean,
// and `{@Term}`, `{@Term.l}`, `{@Term.s}` and `{@Term:other form}` are term refs.
const TOKEN =
  /\{\{|\}\}|\$([A-Za-z_]\w*)|\{([A-Za-z_]\w*):([^{}|]*)\|([^{}|]*)\}|\{@([^{}:.]+)((?:\.[ls])*)(?::([^{}]*))?\}/g;

/** A grouped scenario's declared title, each slot naming a row key. */
export function parseTitle(title: string, rowKeys: string[]): TitlePart[] {
  return tokenize(title, (token, match) => {
    const [, dollarName, phraseName, whenTrue, whenFalse] = match;
    const name = dollarName ?? phraseName ?? '';
    if (!rowKeys.includes(name)) {
      throw new GroupingError(
        `Given.js: ${token} in the title "${title}" names no row key (${rowKeys.join(', ')}).`,
      );
    }
    const phrases = phraseName === undefined ? null : phrasesOf(token, whenTrue, whenFalse);
    return { kind: 'slot', name, phrases };
  });
}

/**
 * A title one scenario shows: a plain test's, or a case's as the runner formatted it. Term tokens
 * become term refs and a phrase token reads the case's Boolean; anything else stays as written.
 */
export function parseShownTitle(
  title: string,
  cells: Record<string, string | boolean> | null,
): (LiteralPart | TermPart)[] {
  return tokenize(title, (token, match) => {
    const [, , phraseName, whenTrue, whenFalse] = match;
    const value = phraseName === undefined ? undefined : cells?.[phraseName];
    if (typeof value !== 'boolean') return { kind: 'literal', value: token };
    const phrases = phrasesOf(token, whenTrue, whenFalse);
    return { kind: 'literal', value: value ? phrases.true : phrases.false };
  });
}

function tokenize<P extends LiteralPart | SlotPart>(
  title: string,
  slot: (token: string, match: RegExpExecArray) => P,
): (P | LiteralPart | TermPart)[] {
  const parts: (P | LiteralPart | TermPart)[] = [];
  const pieces: TextPiece[] = [];
  let literal = '';
  let last = 0;
  const flush = () => {
    if (literal) parts.push({ kind: 'literal', value: literal });
    literal = '';
  };
  for (const match of title.matchAll(TOKEN)) {
    pieces.push({ literal: title.slice(last, match.index) });
    literal += title.slice(last, match.index);
    last = match.index + match[0].length;
    const token = match[0];
    const termName = match[5];
    if (token === '{{' || token === '}}') {
      literal += token.charAt(0);
      pieces.push({ literal: token.charAt(0) });
    } else if (termName !== undefined) {
      flush();
      pieces.push({ hole: token });
      parts.push({
        kind: 'term',
        name: termName.trim(),
        display: termDisplay(termName.trim(), match[6] ?? '', match[7]),
      });
    } else {
      const part = slot(token, match);
      if (part.kind === 'literal') {
        literal += part.value;
        pieces.push({ literal: part.value });
      } else {
        flush();
        parts.push(part);
        pieces.push({ hole: token });
      }
    }
  }
  literal += title.slice(last);
  pieces.push({ literal: title.slice(last) });
  flush();
  const refusal = spanRefusal(`the title "${title}"`, pieces);
  if (refusal) throw new GroupingError(refusal);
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
  const phrases = { true: whenTrue.trim(), false: whenFalse.trim() };
  if (phrases.true === phrases.false) {
    throw new GroupingError(
      `Given.js: ${token} words true and false the same, so the title would say the same thing in every row. Word them differently.`,
    );
  }
  return phrases;
}
