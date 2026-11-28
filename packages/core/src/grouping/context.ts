// What one group is before anything is promoted out of it: derived once, so the checks and the
// walk agree on which cases are in play. A port of pytest-given's grouping/context.py.
import type { CapturedPart, CapturedStep } from '../capture.ts';
import type { ScenarioResult } from '../report/build.ts';
import type { TermResolver } from '../report/terms.ts';
import type { ErrorInfo, Phase } from '../schema.ts';

/** A step's position in a tree: its index among its siblings at each level, joined by `.`. */
export type StepPath = string;

export interface GroupCase {
  result: ScenarioResult;
  caseId: string;
  nodeId: string;
  error: ErrorInfo | null;
  steps: CapturedStep[];
  indexed: Map<StepPath, CapturedStep>;
}

export interface Group {
  /** The scenario `id` its cases share. */
  id: string;
  /** The declared title, with any ` (n)` its id got. */
  title: string;
  rowKeys: string[];
  cases: GroupCase[];
  /** The first case: the grouped scenario's identity and place in the report. */
  anchor: GroupCase;
  /** The case whose tree defines the shared structure. */
  baseline: GroupCase;
  /** The passed cases; a skipped one records no steps and a failed one may stop mid-tree. */
  comparable: GroupCase[];
  /** ` (file:line)` of the scenario(…) call, for messages. */
  at: string;
  resolveTerm: TermResolver;
}

/** Where the walk is: one narration part in the baseline tree. */
export interface PartSite {
  path: StepPath;
  index: number;
  phase: Phase;
}

export function buildGroup(
  base: Omit<Group, 'anchor' | 'baseline' | 'comparable' | 'cases'>,
  cases: Omit<GroupCase, 'indexed' | 'steps'>[],
): Group {
  const indexedCases: GroupCase[] = cases.map((c) => {
    const steps = c.result.recorded?.steps ?? [];
    return { ...c, steps, indexed: new Map(walkSteps(steps)) };
  });
  const comparable = indexedCases.filter((c) => c.result.status === 'passed');
  const first = indexedCases[0];
  if (!first) throw new Error('Given.js: a group without cases');
  return {
    ...base,
    cases: indexedCases,
    anchor: first,
    baseline: comparable[0] ?? indexedCases.find((c) => c.steps.length > 0) ?? first,
    comparable,
  };
}

/** Each step with its path, depth first in pre-order. */
export function walkSteps(steps: CapturedStep[], prefix = ''): [StepPath, CapturedStep][] {
  return steps.flatMap((step, index) => {
    const path = prefix ? `${prefix}.${String(index)}` : String(index);
    return [[path, step] as [StepPath, CapturedStep], ...walkSteps(step.children, path)];
  });
}

/** Each comparable case's part at the baseline's position; rule 6 makes every lookup succeed. */
export function partsAt(group: Group, site: PartSite): [GroupCase, CapturedPart][] {
  return group.comparable.flatMap((c) => {
    const part = c.indexed.get(site.path)?.narration.parts[site.index];
    return part ? [[c, part] as [GroupCase, CapturedPart]] : [];
  });
}
