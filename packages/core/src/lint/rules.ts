// The runtime rules, over the built report: a port of pytest-given's lint/runtime_rules.py.
import { tagOf } from '../capture.ts';
import { avoidedWord } from '../glossary/avoid.ts';
import { resolveName } from '../glossary/read.ts';
import { derivedId, nameKey, nameKeys } from '../glossary/text.ts';
import { locatedSpans, spanText, unwrappedText } from '../markdown/markdown.ts';
import type {
  Glossary,
  GlossaryTerm,
  Narration,
  Phase,
  Report,
  Scenario,
  SourceLocation,
  Step,
} from '../schema.ts';
import type { RawFinding, RuleId, StepSources } from './catalog.ts';

/** Every rule in `enabled`, once per report scenario. */
export function runRules(
  report: Report,
  sources: StepSources,
  enabled: ReadonlySet<RuleId>,
): RawFinding[] {
  const context: Context = { report, sources, glossary: report.glossary };
  return RUNS.filter(([rule]) => enabled.has(rule)).flatMap(([, rule]) => rule(context));
}

interface Context {
  report: Report;
  sources: StepSources;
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
        subject: subjectOf(scenario),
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
      const term = slug === null ? undefined : terms.get(slug);
      if (slug === null || !term) continue;
      let shadow = shadowing.get(slug);
      if (!shadow) {
        shadow = { tag, term, scenarios: new Set() };
        shadowing.set(slug, shadow);
      }
      shadow.scenarios.add(subjectOf(scenario));
    }
  }
  return [...shadowing].map(([slug, { tag, term, scenarios }]) => {
    const [example] = scenarios;
    const count = `${String(scenarios.size)} ${scenarios.size === 1 ? 'scenario' : 'scenarios'}`;
    return {
      rule: 'tag-shadows-term',
      subject: slug,
      location: null,
      message: `tag '${tag}' duplicates glossary term '${term.canonical}' (${count}, e.g. ${example ?? ''})`,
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
      if (span.kind !== 'emphasis' || !span.strong) continue;
      if (span.content.some((part) => part.kind !== 'plain')) continue;
      const text = spanText(span);
      if (!resolveName(glossary, text)) unresolved.add(text);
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
function avoidedWords({ report, sources, glossary }: Context): RawFinding[] {
  if (!glossary) return [];
  const words = avoided(glossary);
  return report.scenarios.flatMap((scenario) => {
    const texts = textsOf(scenario, sources);
    return words.flatMap((word) => {
      const hit = texts.find((text) => word.pattern.test(text.text));
      if (!hit) return [];
      const preferred = word.preferred.map((name) => `'${name}'`).join(' or ');
      return [
        {
          rule: 'avoided-word' as const,
          subject: subjectOf(scenario),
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
    .map((key) => key.split(' ').map(escaped).join('[\\s-]+'))
    .join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${spellings})(?![\\p{L}\\p{N}_])`, 'iu');
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface Text {
  kind: 'scenario title' | 'step text';
  location: SourceLocation | null;
  text: string;
}

/** The prose a reader reads: literal parts without code spans, and both phrases of a token. */
function textsOf(scenario: Scenario, sources: StepSources): Text[] {
  const texts = narrationTexts('scenario title', scenario.source, scenario.narration);
  for (const step of allSteps(scenario.steps)) {
    const location = sources.get(step) ?? scenario.source;
    texts.push(...narrationTexts('step text', location, step.narration));
  }
  return texts;
}

function narrationTexts(
  kind: Text['kind'],
  location: SourceLocation | null,
  narration: Narration,
): Text[] {
  if (narration.parts.length === 0) {
    return [{ kind, location, text: unwrappedText(narration.text, { code: false }) }];
  }
  return narration.parts.flatMap((part): Text[] => {
    if ('value' in part)
      return [{ kind, location, text: unwrappedText(part.value, { code: false }) }];
    if ('phrases' in part && part.phrases) {
      return [part.phrases.true, part.phrases.false].map((text) => ({ kind, location, text }));
    }
    return [];
  });
}

function narrationsOf(scenario: Scenario): Narration[] {
  return [scenario.narration, ...allSteps(scenario.steps).map((step) => step.narration)];
}

/** Every step, depth-first. */
function allSteps(steps: Step[]): Step[] {
  return steps.flatMap((step) => [step, ...allSteps(step.children)]);
}

/** What names a scenario across reports: a case's node ID, else the scenario's ID. */
function subjectOf(scenario: Scenario): string {
  return scenario.case_identity?.node_id ?? scenario.id;
}

// In rule order, so that a disabled rule is never walked.
const RUNS: readonly [RuleId, (context: Context) => RawFinding[]][] = [
  ['missing-phase', missingPhase],
  ['tag-shadows-term', tagShadowsTerm],
  ['dead-term', deadTerm],
  ['unresolved-definition-ref', unresolvedDefinitionRef],
  ['avoided-word', avoidedWords],
];
