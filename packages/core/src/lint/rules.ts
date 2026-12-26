// The runtime rules, over the built report: a port of pytest-given's lint/runtime_rules.py.
import { tagOf } from '../capture.ts';
import { avoidedWord } from '../glossary/avoid.ts';
import { definitionRefText, resolveName } from '../glossary/names.ts';
import { derivedId, nameKey, nameKeys } from '../glossary/text.ts';
import { locatedSpans, unwrappedText } from '../markdown/markdown.ts';
import {
  type Glossary,
  type GlossaryTerm,
  type Narration,
  type Phase,
  type Phrases,
  type Report,
  type Scenario,
  scenarioName,
  type SourceLocation,
  type Step,
} from '../schema.ts';
import { escapedRegExp, plural } from '../strings.ts';
import type { RawFinding, RuleId } from './catalog.ts';
import type { NarrationFacts } from './facts.ts';

/** Every rule in `enabled`, so that a rule set off is never walked. */
export function runRules(
  report: Report,
  facts: NarrationFacts,
  enabled: ReadonlySet<RuleId>,
): RawFinding[] {
  const context: Context = { report, facts, glossary: report.glossary };
  return [...enabled].flatMap((rule) => RUNS[rule](context));
}

interface Context {
  report: Report;
  facts: NarrationFacts;
  /** Null when the run has none, which the term rules take as nothing to say. */
  glossary: Glossary | null;
}

const PHASES: readonly Phase[] = ['given', 'when', 'then'];

/** A passed scenario lacks a phase; a failed one may lack it only because it stopped. */
function missingPhase({ report }: Context): RawFinding[] {
  return report.scenarios.flatMap((scenario) => {
    if (scenario.status !== 'passed') return [];
    const present = new Set(allSteps(scenario.steps).map((step) => step.phase));
    const missing = PHASES.filter((phase) => !present.has(phase));
    if (missing.length === 0) return [];
    return [
      {
        rule: 'missing-phase',
        subject: scenarioName(scenario),
        location: scenario.source,
        message: `missing: ${missing.map(tagOf).join(', ')}`,
      },
    ];
  });
}

/** One finding per tag, not per scenario: the fix is renaming the tag once. */
function tagShadowsTerm({ report, glossary }: Context): RawFinding[] {
  if (!glossary) return [];
  const terms = new Map(glossary.terms.map((term) => [term.id, term]));
  const shadowing = new Map<string, { tag: string; term: GlossaryTerm; scenarios: Set<string> }>();
  for (const scenario of report.scenarios) {
    for (const tag of scenario.tags) {
      const slug = derivedId(tag);
      if (slug === null) continue;
      const term = terms.get(slug);
      if (!term) continue;
      let shadow = shadowing.get(slug);
      if (!shadow) {
        shadow = { tag, term, scenarios: new Set() };
        shadowing.set(slug, shadow);
      }
      shadow.scenarios.add(scenarioName(scenario));
    }
  }
  return [...shadowing].map(([slug, { tag, term, scenarios }]) => {
    const [example] = scenarios;
    return {
      rule: 'tag-shadows-term',
      subject: slug,
      location: null,
      message: `tag '${tag}' duplicates glossary term '${term.canonical}' (${plural(scenarios.size, 'scenario')}, e.g. ${example ?? ''})`,
    };
  });
}

function deadTerm({ report, glossary }: Context): RawFinding[] {
  if (!glossary) return [];
  const referenced = new Set<string>();
  for (const scenario of report.scenarios) {
    for (const narration of narrationsOf(scenario)) {
      for (const part of narration.parts) if ('term_id' in part) referenced.add(part.term_id);
    }
  }
  return glossary.terms
    .filter((term) => !referenced.has(term.id))
    .map((term) => ({
      rule: 'dead-term',
      subject: term.id,
      location: term.source,
      message: `term '${term.canonical}' is referenced by no scenario title and no step`,
    }));
}

/** A bold span of plain text that names no term: a definition ref a rename left behind. */
function unresolvedDefinitionRef({ glossary }: Context): RawFinding[] {
  if (!glossary) return [];
  return glossary.terms.flatMap((term) => {
    const unresolved = new Set<string>();
    for (const { span } of locatedSpans(term.definition?.text ?? '')) {
      const text = definitionRefText(span);
      if (text !== null && !resolveName(glossary, text)) unresolved.add(text);
    }
    return [...unresolved].map((text) => ({
      rule: 'unresolved-definition-ref' as const,
      subject: term.id,
      location: term.source,
      message: `definition of '${term.canonical}' bolds '${text}', which names no glossary term`,
    }));
  });
}

/** One finding per scenario and word, for its first use. */
function avoidedWords({ report, facts, glossary }: Context): RawFinding[] {
  if (!glossary) return [];
  const words = avoided(glossary);
  if (words.length === 0) return [];
  return report.scenarios.flatMap((scenario) => {
    const texts = textsOf(scenario, facts);
    return words.flatMap((word) => {
      const hit = texts.find((text) => word.pattern.test(text.text));
      if (!hit) return [];
      const preferred = word.preferred.map((name) => `'${name}'`).join(' or ');
      return [
        {
          rule: 'avoided-word' as const,
          subject: scenarioName(scenario),
          location: hit.location,
          message: `${hit.kind} uses '${word.spelling}', which the glossary avoids in favour of ${preferred}`,
        },
      ];
    });
  });
}

interface AvoidedWord {
  spelling: string;
  pattern: RegExp;
  preferred: string[];
}

/** Each distinct avoided word once, with the terms that avoid it in glossary order. */
function avoided(glossary: Glossary): AvoidedWord[] {
  const words = new Map<string, AvoidedWord>();
  for (const term of glossary.terms) {
    for (const entry of term.avoid) {
      const spelling = avoidedWord(entry);
      const key = nameKey(spelling);
      let word = words.get(key);
      if (!word) {
        word = { spelling, pattern: wordPattern(spelling), preferred: [] };
        words.set(key, word);
      }
      if (!word.preferred.includes(term.canonical)) word.preferred.push(term.canonical);
    }
  }
  return [...words.values()];
}

/** Each spelling `nameKeys` counts, as a whole word in any case. */
function wordPattern(spelling: string): RegExp {
  const spellings = [...nameKeys(spelling)]
    .sort()
    .map((key) => key.split(' ').map(escapedRegExp).join('[\\s-]+'))
    .join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${spellings})(?![\\p{L}\\p{N}_])`, 'iu');
}

interface Text {
  kind: 'scenario title' | 'step text';
  location: SourceLocation | null;
  text: string;
}

/**
 * The prose a reader reads, title first: literal parts without code spans, and both phrases of each
 * phrase token, which the facts hold since the report may show only the one a case took.
 */
function textsOf(scenario: Scenario, facts: NarrationFacts): Text[] {
  return [scenario, ...allSteps(scenario.steps)].flatMap((owner) => {
    const fact = facts.get(owner);
    const kind = owner === scenario ? 'scenario title' : 'step text';
    return proseOf(kind, fact?.source ?? scenario.source, owner.narration, fact?.phrases ?? []);
  });
}

function proseOf(
  kind: Text['kind'],
  location: SourceLocation | null,
  narration: Narration,
  phrases: Phrases[],
): Text[] {
  const literals =
    narration.parts.length === 0
      ? [narration.text]
      : narration.parts.flatMap((part) => ('value' in part ? [part.value] : []));
  return [
    ...literals.map((text) => unwrappedText(text, { code: false })),
    ...phrases.flatMap((both) => [both.true, both.false]),
  ].map((text) => ({ kind, location, text }));
}

function narrationsOf(scenario: Scenario): Narration[] {
  return [scenario.narration, ...allSteps(scenario.steps).map((step) => step.narration)];
}

/** Every step, depth-first. */
function allSteps(steps: Step[]): Step[] {
  return steps.flatMap((step) => [step, ...allSteps(step.children)]);
}

const RUNS: Readonly<Record<RuleId, (context: Context) => RawFinding[]>> = {
  'missing-phase': missingPhase,
  'tag-shadows-term': tagShadowsTerm,
  'avoided-word': avoidedWords,
  'unresolved-definition-ref': unresolvedDefinitionRef,
  'dead-term': deadTerm,
};
