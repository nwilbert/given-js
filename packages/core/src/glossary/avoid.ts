// pytest-given refuses an avoided word that names a term, the avoiding term included, in a code
// glossary and a file glossary alike (capture/glossary.py's check_avoided_words).
import { GivenError } from '../errors.ts';
import type { GlossaryTerm } from '../schema.ts';
import { unwrappedText } from '../markdown/markdown.ts';
import { nameKeys } from './text.ts';

/** Fails on an avoided word of a file glossary's term that names a term; `where` prefixes it. */
export function checkAvoidedNames(
  terms: readonly GlossaryTerm[],
  where: (term: GlossaryTerm) => string,
): void {
  const named = terms.map((term) => ({ term, keys: nameKeys(term.canonical) }));
  for (const avoiding of terms) {
    for (const entry of avoiding.avoid) {
      const keys = nameKeys(avoidedWord(entry));
      const hit = named.find((n) => overlaps(keys, n.keys));
      if (hit) {
        throw new GivenError(`${where(avoiding)}${avoidedWordMessage(entry, avoiding, hit.term)}`);
      }
    }
  }
}

export function avoidedWordMessage(
  entry: string,
  avoiding: GlossaryTerm,
  named: GlossaryTerm,
): string {
  return `avoided word '${avoidedWord(entry)}' of term '${avoiding.canonical}' names term '${named.canonical}'.`;
}

/** An avoid entry's word, or the run fails on one that is only a note: `where` prefixes it. */
export function requiredAvoidedWord(entry: string, where = ''): string {
  const word = avoidedWord(entry);
  if (!word) throw new GivenError(`${where}avoid entry '${entry}' has no avoided word.`);
  return word;
}

/** An avoid entry's word: before its trailing parenthesized note, markup unwrapped. */
export function avoidedWord(entry: string): string {
  let text = entry.trim();
  if (text.endsWith(')')) {
    let depth = 0;
    for (let i = text.length - 1; i >= 0; i--) {
      depth += text[i] === ')' ? 1 : text[i] === '(' ? -1 : 0;
      if (depth === 0) {
        text = text.slice(0, i);
        break;
      }
    }
  }
  return unwrappedText(text).trim();
}

export function overlaps(a: Set<string>, b: Set<string>): boolean {
  return [...a].some((key) => b.has(key));
}
