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
  /** The passed cases. Only these can refuse the group over a value: a failed one costs nobody the report. */
  passed: GroupCase[];
  /**
   * The steps each case shares with the baseline: all for a passed one, once rule 6 has run, and for
   * any other those up to where it stopped or took another path.
   */
  shared: Map<GroupCase, CapturedStep[]>;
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
  base: Omit<Group, 'baseline' | 'passed' | 'shared' | 'cases'>,
  cases: GroupCase[],
): Group {
  const passed = cases.filter(hasPassed);
  const first = cases[0];
  invariant(first, 'a group without cases');
  // Without a passed case, one that reached its body shows more of the scenario than one that did not.
  const recorded = cases.filter((c) => c.steps.length > 0);
  const setUp = recorded.find((c) => c.result.setupPassed);
  const baseline = passed[0] ?? setUp ?? recorded[0] ?? first;
  return {
    ...base,
    cases,
    baseline,
    passed,
    shared: new Map(cases.map((c) => [c, sharedSteps(baseline, c)])),
  };
}

export function hasPassed(c: GroupCase): boolean {
  return c.result.status === 'passed';
}

/** The step at the baseline's position, of each case that shares it. */
export function stepsAt(group: Group, index: number): [GroupCase, CapturedStep][] {
  return [...group.shared].flatMap(([c, steps]) => {
    const step = steps[index];
    return step ? [[c, step]] : [];
  });
}

/** The part at the baseline's position, of each case that shares its step; rule 6 makes every lookup succeed. */
export function partsAt(group: Group, site: PartSite): [GroupCase, CapturedPart][] {
  return stepsAt(group, site.step).flatMap(([c, step]) => {
    const part = step.narration.parts[site.part];
    return part ? [[c, part]] : [];
  });
}

/**
 * A case whose setup failed shares none: Playwright runs the hooks after a failed one, so it can lack a
 * step in the middle.
 */
function sharedSteps(baseline: GroupCase, c: GroupCase): CapturedStep[] {
  if (c !== baseline && !c.result.setupPassed) return [];
  const parted = c.steps.findIndex((step, i) => step.phase !== baseline.steps[i]?.phase);
  return parted === -1 ? c.steps : c.steps.slice(0, parted);
}
