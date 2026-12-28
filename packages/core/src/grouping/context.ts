// What one group is before anything is promoted out of it: derived once, so the checks and the
// walk agree on which cases are in play. A port of pytest-given's grouping/context.py.
import type { CapturedPart, CapturedStep, ScenarioResult } from '../capture.ts';
import { invariant } from '../errors.ts';
import type { TermResolver } from '../glossary/terms.ts';
import type { ErrorInfo, Phase } from '../schema.ts';

export interface GroupCase {
  result: ScenarioResult;
  caseId: string;
  nodeId: string;
  error: ErrorInfo | null;
  steps: CapturedStep[];
}

export interface Group {
  /** The scenario `id` its cases share. */
  id: string;
  rowKeys: string[];
  cases: GroupCase[];
  /** The case whose steps define the shared structure. */
  baseline: GroupCase;
  /** The passed cases; a skipped one records no steps and a failed one may stop between them. */
  comparable: GroupCase[];
  /** ` (file:line)` of the scenario(…) call, for messages. */
  at: string;
  resolveTerm: TermResolver;
}

/** Where the walk is: one narration part of a baseline step. */
export interface PartSite {
  /** The step's position among its case's. */
  step: number;
  /** The part's in the step's narration. */
  part: number;
  phase: Phase;
}

export function buildGroup(
  base: Omit<Group, 'baseline' | 'comparable' | 'cases'>,
  cases: GroupCase[],
): Group {
  const comparable = cases.filter((c) => c.result.status === 'passed');
  const first = cases[0];
  invariant(first, 'a group without cases');
  // Without a passed case, one that reached its body shows more of the scenario than one that did not.
  const recorded = cases.filter((c) => c.steps.length > 0);
  const setUp = recorded.find((c) => c.result.setupPassed);
  return {
    ...base,
    cases,
    baseline: comparable[0] ?? setUp ?? recorded[0] ?? first,
    comparable,
  };
}

/** Each comparable case's part at the baseline's position; rule 6 makes every lookup succeed. */
export function partsAt(group: Group, site: PartSite): [GroupCase, CapturedPart][] {
  return group.comparable.flatMap((c) => {
    const part = c.steps[site.step]?.narration.parts[site.part];
    return part ? [[c, part] as [GroupCase, CapturedPart]] : [];
  });
}
