// A glossary declared in code, a port of pytest-given's capture/glossary.py: each declaration
// registers a term and returns its handle, so a suite names its terms through variables.
import { GivenError } from '../errors.ts';
import { relPath } from '../report/identity.ts';
import type { Glossary, GlossaryTerm, TermKind } from '../schema.ts';
import { type CallSite, captureCallSite, describeSite } from '../source/call-site.ts';
import { unwrappedText } from './markdown.ts';
import { resolvedDefinition } from './read.ts';
import { type TermHandle, term } from './term.ts';
import { derivedId, nameKey, nameKeys } from './text.ts';

export interface TermOptions {
  /** Words the team does not use for this term; a trailing parenthesized note is allowed. */
  avoid?: string[];
}

/** Declares a term whose kind is left to inference from the stories. */
export type Declare = (name: string, definition?: string, options?: TermOptions) => TermHandle;

/** Declares terms into its glossary under one section name. */
export interface GlossarySection extends Declare {
  actor: Declare;
  workObject: Declare;
  activity: Declare;
}

export interface CodeGlossary extends GlossarySection {
  /** Terms declared under the heading `name`; two sections of one name are one. */
  section(name: string): GlossarySection;
}

/** A glossary declared in code: `export const pg = glossary();`. One per suite. */
export function glossary(): CodeGlossary {
  const registry: Registry = new Map();
  const pg = Object.assign(declarations(registry, null), {
    section(name: string): GlossarySection {
      const stripped = name.trim();
      if (!stripped) throw new GivenError('Given.js: a glossary section needs a name.');
      return declarations(registry, stripped);
    },
  });
  return Object.defineProperty(pg, GLOSSARY, { value: registry });
}

/** The report's glossary from the one glossary a module's `exports` hold. */
export function codeGlossary(
  exports: Record<string, unknown>,
  module: string,
  root: string,
): Glossary {
  const registries = new Set(
    Object.values(exports)
      .filter((value): value is CodeGlossary => typeof value === 'function' && GLOSSARY in value)
      .map((value) => (value as unknown as Record<typeof GLOSSARY, Registry>)[GLOSSARY]),
  );
  const [registry, ...others] = registries;
  if (!registry) {
    throw new GivenError(
      `Given.js: ${module} exports no glossary(); export const pg = glossary();`,
    );
  }
  if (others.length > 0) {
    throw new GivenError(`Given.js: ${module} exports more than one glossary(); a suite has one.`);
  }
  const result: Glossary = { terms: [] };
  for (const registered of registry.values()) {
    result.terms.push({
      ...registered.term,
      source: registered.site
        ? { relpath: relPath(root, registered.site.file), line: registered.site.line }
        : null,
    });
  }
  // Late, since a definition may name a term declared after it.
  for (const t of result.terms) {
    if (t.definition) t.definition = resolvedDefinition(t.definition.text, result);
  }
  return result;
}

// Symbol.for, since the reporter's copy of Core reads a glossary the suite's copy built.
const GLOSSARY = Symbol.for('given-js.glossary');

interface Registered {
  term: GlossaryTerm;
  site: CallSite | null;
}

type Registry = Map<string, Registered>;

function declarations(registry: Registry, section: string | null): GlossarySection {
  const declarer = (kind: TermKind | null): Declare => {
    const declare: Declare = (name, definition, options) =>
      register(registry, { kind, name, definition, section, options }, captureCallSite(declare));
    return declare;
  };
  return Object.assign(declarer(null), {
    actor: declarer('actor'),
    workObject: declarer('object'),
    activity: declarer('activity'),
  });
}

interface Declaration {
  kind: TermKind | null;
  name: string;
  definition: string | undefined;
  section: string | null;
  options: TermOptions | undefined;
}

function register(registry: Registry, d: Declaration, site: CallSite | null): TermHandle {
  const id = derivedId(d.name);
  if (id === null) {
    throw new GivenError(
      `Given.js: derived id is empty for '${d.name}'; provide a name with at least one ASCII alphanumeric character.`,
    );
  }
  const definition = d.definition?.trim();
  const candidate: GlossaryTerm = {
    id,
    kind: d.kind,
    canonical: d.name,
    definition: definition ? { text: definition, parts: [{ value: definition }] } : null,
    source: null,
    section: d.section,
    avoid: avoidEntries(d.name, d.options?.avoid ?? []),
  };
  const existing = registry.get(id);
  if (existing) {
    const differs = differences(existing.term, candidate);
    if (differs.length === 0) return term(existing.term.canonical);
    const where = existing.site
      ? `its registration at ${describeSite(existing.site)}`
      : 'an earlier registration';
    throw new GivenError(
      `Given.js: term '${d.name}' (id '${id}') conflicts with ${where} (${differs.join('; ')}).`,
    );
  }
  checkAvoidedWords(
    [...registry.values()].map((r) => r.term),
    candidate,
  );
  registry.set(id, { term: candidate, site });
  return term(d.name);
}

/** Each field a repeat declares otherwise, as `kind 'actor', now 'object'`; none for an exact repeat. */
function differences(existing: GlossaryTerm, repeat: GlossaryTerm): string[] {
  const fields: [string, string | null | string[], string | null | string[]][] = [
    ['kind', existing.kind, repeat.kind],
    ['name', existing.canonical, repeat.canonical],
    ['definition', existing.definition?.text ?? null, repeat.definition?.text ?? null],
    ['section', existing.section, repeat.section],
    ['avoid', existing.avoid, repeat.avoid],
  ];
  return fields
    .filter(([, before, now]) => shown(before) !== shown(now))
    .map(([field, before, now]) => `${field} ${shown(before)}, now ${shown(now)}`);
}

function shown(value: string | null | string[]): string {
  if (value === null) return 'none';
  if (Array.isArray(value)) return `[${value.map(shown).join(', ')}]`;
  return `'${value}'`;
}

/** The entries trimmed, each with an avoided word, a repeat of an earlier word dropped. */
function avoidEntries(name: string, entries: string[]): string[] {
  if (typeof entries === 'string') {
    throw new GivenError(
      `Given.js: term '${name}' takes its avoided words as a list, as avoid: ['${String(entries)}'].`,
    );
  }
  const kept = new Map<string, string>();
  for (const raw of entries) {
    const entry = raw.trim();
    if (!entry) throw new GivenError(`Given.js: term '${name}' has an empty avoid entry.`);
    const word = avoidedWord(entry);
    if (!word) throw new GivenError(`Given.js: avoid entry '${entry}' has no avoided word.`);
    if (!kept.has(nameKey(word))) kept.set(nameKey(word), entry);
  }
  return [...kept.values()];
}

/** Refuses an avoided word of `added` naming a term, itself included, or one naming `added`. */
function checkAvoidedWords(registered: GlossaryTerm[], added: GlossaryTerm): void {
  for (const entry of added.avoid) {
    for (const named of [added, ...registered]) {
      if (overlaps(entry, named)) throw avoidedWordError(entry, added, named);
    }
  }
  for (const avoiding of registered) {
    for (const entry of avoiding.avoid) {
      if (overlaps(entry, added)) throw avoidedWordError(entry, avoiding, added);
    }
  }
}

function overlaps(entry: string, named: GlossaryTerm): boolean {
  const keys = nameKeys(named.canonical);
  return [...nameKeys(avoidedWord(entry))].some((key) => keys.has(key));
}

function avoidedWordError(entry: string, avoiding: GlossaryTerm, named: GlossaryTerm): GivenError {
  return new GivenError(
    `Given.js: avoided word '${avoidedWord(entry)}' of term '${avoiding.canonical}' names term '${named.canonical}'.`,
  );
}

/** An avoid entry's word: before its trailing parenthesized note, markup unwrapped. */
function avoidedWord(entry: string): string {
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
