import { captureCallSite, claimScenario, type ScenarioMeta } from '@given-js/core/adapter';
import type { TestOptions } from 'vitest';

export interface ScenarioOptions {
  tags?: string[];
  /** On a `test.for` scenario: group its cases into one scenario with a parameter table. */
  groupCases?: boolean;
}

/** Vitest test options that make the test a scenario: `test('…', scenario(), () => …)`. */
export function scenario(options: ScenarioOptions = {}): TestOptions {
  const site = captureCallSite(scenario);
  const { scenarioId, title } = claimScenario(site);
  const given: ScenarioMeta = {
    scenarioId,
    tags: options.tags ?? [],
    groupCases: options.groupCases ?? true,
    title,
    site,
  };
  return { meta: { given } };
}
