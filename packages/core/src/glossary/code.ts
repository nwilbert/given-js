// A glossary declared in code, a port of pytest-given's capture/glossary.py: each declaration
// registers a term and returns its handle, so a suite names its terms through variables.
import { GivenError } from '../errors.ts';
import { relPath } from '../report/identity.ts';
import type { Glossary, GlossaryTerm, TermKind } from '../schema.ts';
import { type CallSite, captureCallSite, describeSite } from '../source/call-site.ts';
import { unwrappedText } from './markdown.ts';
import { requiredId, withResolvedDefinitions } from './read.ts';
import { type TermHandle, term } from './term.ts';
import { nameKey, nameKeys } from './text.ts';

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
      .filter(
        (value): value is { [GLOSSARY]: Registry } =>
          typeof value === 'function' && GLOSSARY in value,
      )
      .map((value) => value[GLOSSARY]),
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
  return withResolvedDefinitions({
    terms: [...registry.values()].map(({ term, site }) => ({
      ...term,
      source: site ? { relpath: relPath(root, site.file), line: site.line } : null,
    })),
  });
}

// Symbol.for, since the reporter's copy of Core reads a glossary the suite's copy built.
const GLOSSARY = Symbol.for('given-js.glossary');

interface Registered {
  term: GlossaryTerm;
  site: CallSite | null;
  /** The name keys of the term's name, kept so each later declaration need not derive them. */
  keys: Set<string>;
  avoided: AvoidedWord[];
}

interface AvoidedWord {
  entry: string;
  keys: Set<string>;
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
  const id = requiredId(d.name, 'Given.js:');
  const definition = d.definition?.trim();
  const avoided = avoidedWords(d.name, d.options?.avoid ?? []);
  const candidate: GlossaryTerm = {
    id,
    kind: d.kind,
    canonical: d.name,
    definition: definition ? { text: definition, parts: [{ value: definition }] } : null,
    source: null,
    section: d.section,
    avoid: avoided.map((word) => word.entry),
  };
  const existing = registry.get(id);
  if (existing) {
    const differs = differences(existing.term, candidate);
    if (differs.length === 0) return term(d.name);
    const where = existing.site
      ? `its registration at ${describeSite(existing.site)}`
      : 'an earlier registration';
    throw new GivenError(
      `Given.js: term '${d.name}' (id '${id}') conflicts with ${where} (${differs.join('; ')}).`,
    );
  }
  const added: Registered = { term: candidate, site, keys: nameKeys(d.name), avoided };
  checkAvoidedWords(registry, added);
  registry.set(id, added);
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
function avoidedWords(name: string, entries: string[]): AvoidedWord[] {
  if (typeof entries === 'string') {
    throw new GivenError(
      `Given.js: term '${name}' takes its avoided words as a list, as avoid: ['${String(entries)}'].`,
    );
  }
  const kept = new Map<string, AvoidedWord>();
  for (const raw of entries) {
    const entry = raw.trim();
    if (!entry) throw new GivenError(`Given.js: term '${name}' has an empty avoid entry.`);
    const word = avoidedWord(entry);
    if (!word) throw new GivenError(`Given.js: avoid entry '${entry}' has no avoided word.`);
    if (!kept.has(nameKey(word))) kept.set(nameKey(word), { entry, keys: nameKeys(word) });
  }
  return [...kept.values()];
}

/** Refuses an avoided word of `added` naming a term, itself included, or one naming `added`. */
function checkAvoidedWords(registry: Registry, added: Registered): void {
  for (const word of added.avoided) {
    for (const named of [added, ...registry.values()]) {
      if (overlaps(word.keys, named.keys))
        throw avoidedWordError(word.entry, added.term, named.term);
    }
  }
  for (const avoiding of registry.values()) {
    for (const word of avoiding.avoided) {
      if (overlaps(word.keys, added.keys))
        throw avoidedWordError(word.entry, avoiding.term, added.term);
    }
  }
}

function overlaps(a: Set<string>, b: Set<string>): boolean {
  return [...a].some((key) => b.has(key));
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
