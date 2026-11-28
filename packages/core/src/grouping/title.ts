import type { Phrases } from '../schema.ts';
import { GroupingError } from './errors.ts';

export type TitlePart =
  { kind: 'literal'; value: string } | { kind: 'slot'; name: string; phrases: Phrases | null };

// `{{` and `}}` are braces, `$name` is Vitest's own placeholder, `{name:a|b}` words a Boolean.
const TOKEN = /\{\{|\}\}|\$([A-Za-z_][\w]*)|\{([A-Za-z_][\w]*):([^{}|]*)\|([^{}|]*)\}/g;

/** A declared title's tokens, each slot naming a row key. */
export function parseTitle(title: string, rowKeys: string[]): TitlePart[] {
  const parts: TitlePart[] = [];
  let literal = '';
  let last = 0;
  for (const match of title.matchAll(TOKEN)) {
    literal += title.slice(last, match.index);
    last = match.index + match[0].length;
    const [token, dollarName, phraseName, whenTrue, whenFalse] = match;
    if (token === '{{' || token === '}}') {
      literal += token.charAt(0);
      continue;
    }
    const name = dollarName ?? phraseName ?? '';
    if (!rowKeys.includes(name)) {
      throw new GroupingError(
        `Given.js: ${token} in the title "${title}" names no row key (${rowKeys.join(', ')}).`,
      );
    }
    const phrases = phraseName === undefined ? null : phrasesOf(token, whenTrue, whenFalse);
    if (literal) parts.push({ kind: 'literal', value: literal });
    literal = '';
    parts.push({ kind: 'slot', name, phrases });
  }
  literal += title.slice(last);
  if (literal) parts.push({ kind: 'literal', value: literal });
  return parts;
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
