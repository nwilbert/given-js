import { captureCallSite, claimScenario, type ScenarioMeta } from '@given-js/core';
import type { TestOptions } from 'vitest';
import './meta.ts';

export interface ScenarioOptions {
  tags?: string[];
  /** On a `test.for` scenario: group its cases into one scenario with a parameter table. */
  groupCases?: boolean;
}

/** Vitest test options that make the test a scenario: `test('…', scenario(), () => …)`. */
export function scenario(options: ScenarioOptions = {}): TestOptions {
  const site = captureCallSite(scenario);
  const claimed = claimScenario(site);
  const given: ScenarioMeta = {
    scenarioId: claimed.scenarioId,
    tags: options.tags ?? [],
    groupCases: options.groupCases ?? true,
    title: claimed.title,
    titlePieces: null,
    site,
    rowKeys: claimed.rowKeys,
  };
  return { meta: { given } };
}
