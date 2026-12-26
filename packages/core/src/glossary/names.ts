// The names of a glossary's terms, whichever way it is declared: a term's ID, the term a name spells,
// and the term refs in a definition, a port of pytest-given's capture/definition_refs.py.
import { GivenError } from '../errors.ts';
import { type InlineSpan, locatedSpans, spanText } from '../markdown/markdown.ts';
import type { Definition, Glossary, GlossaryTerm } from '../schema.ts';
import { derivedId, nameKey, nameKeys } from './text.ts';

/** A term's ID, or the run fails: `where`, empty or ending in a space, prefixes the message. */
export function requiredId(name: string, where: string): string {
  const id = derivedId(name);
  if (id === null) {
    throw new GivenError(
      `${where}derived id is empty for '${name}'; provide a name with at least one ASCII alphanumeric character.`,
    );
  }
  return id;
}

/** Each definition's term refs resolved, once every term exists: one may name a later term. */
export function withResolvedDefinitions(glossary: Glossary): Glossary {
  for (const term of glossary.terms)
    if (term.definition) term.definition = resolvedDefinition(term.definition.text, glossary);
  return glossary;
}

/** The term a name spells: its canonical name or S-form, in any case. */
export function resolveName(glossary: Glossary, name: string): GlossaryTerm | null {
  let byKey = termsByKey.get(glossary);
  if (!byKey) {
    byKey = new Map();
    for (const term of glossary.terms) {
      for (const key of nameKeys(term.canonical)) if (!byKey.has(key)) byKey.set(key, term);
    }
    termsByKey.set(glossary, byKey);
  }
  return byKey.get(nameKey(name)) ?? null;
}

/** A bold span's text, if it could be a definition ref: one holding a code span formats a word. */
export function definitionRefText(span: InlineSpan): string | null {
  if (span.kind !== 'emphasis' || !span.strong) return null;
  if (span.content.some((part) => part.kind !== 'plain')) return null;
  return spanText(span);
}

// Every step's term ref resolves through here.
const termsByKey = new WeakMap<Glossary, Map<string, GlossaryTerm>>();

/** Bold spans of plain text that name a term become term refs; the rest stays literal. */
function resolvedDefinition(text: string, glossary: Glossary): Definition {
  const parts: Definition['parts'] = [];
  let end = 0;
  for (const { span, start, end: stop } of locatedSpans(text)) {
    const display = definitionRefText(span);
    if (display === null) continue;
    const target = resolveName(glossary, display);
    if (!target) continue;
    if (end < start) parts.push({ value: text.slice(end, start) });
    parts.push({ term_id: target.id, display });
    end = stop;
  }
  if (end < text.length) parts.push({ value: text.slice(end) });
  return { text, parts };
}
