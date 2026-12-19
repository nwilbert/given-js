// What the report leaves out of its narrations, read back from what they were built from. Only the
// lint needs it, so only a run with the lint on walks the report for it.
import { capturedOf, shownPhrasesOf } from '../capture.ts';
import { invariant } from '../errors.ts';
import { relPath } from '../paths.ts';
import type { Narration, Phrases, Report, Scenario, SourceLocation, Step } from '../schema.ts';

/** A scenario's facts are its title's, a step's its text's. */
export type NarrationFacts = ReadonlyMap<Scenario | Step, NarrationFact>;

export interface NarrationFact {
  /** Where a step was written, while the workers kept it; a title's is its scenario's. */
  source: SourceLocation | null;
  /** Both phrases of each phrase token, where the narration may show only the one a case took. */
  phrases: Phrases[];
}

export function narrationFacts(report: Report, root: string): NarrationFacts {
  const facts = new Map<Scenario | Step, NarrationFact>();
  const note = (steps: Step[]): void => {
    for (const step of steps) {
      const captured = capturedOf(step);
      invariant(captured, 'every report step is built from a captured one');
      const { site, narration } = captured;
      facts.set(step, {
        source: site ? { relpath: relPath(root, site.file), line: site.line } : null,
        phrases: narration.parts.flatMap((part) =>
          part.kind === 'value' && part.phrases ? [part.phrases] : [],
        ),
      });
      note(step.children);
    }
  };
  for (const scenario of report.scenarios) {
    facts.set(scenario, { source: null, phrases: titlePhrases(scenario.narration) });
    note(scenario.steps);
  }
  return facts;
}

/** A grouped title's placeholders keep both phrases; a title shown on its own read one. */
function titlePhrases(narration: Narration): Phrases[] {
  const placeheld = narration.parts.flatMap((part) =>
    'phrases' in part && part.phrases ? [part.phrases] : [],
  );
  return [...placeheld, ...shownPhrasesOf(narration)];
}
