import { captureCallSite, claimScenario, type ScenarioMeta, tagList } from '@given-js/core/adapter';
import type { TestOptions } from 'vitest';

export interface ScenarioOptions {
  tags?: string | readonly string[];
  /**
   * The rows of the `test.for` or `test.each` this marks, the same array it takes: objects whose keys
   * are the parameter table's columns.
   */
  rows?: readonly object[];
  /** On a `test.for` scenario: group its cases into one scenario with a parameter table. */
  groupCases?: boolean;
}

/** Vitest test options that make the test a scenario: `test('…', scenario(), () => …)`. */
export function scenario(options: ScenarioOptions = {}): TestOptions {
  const site = captureCallSite(scenario);
  const given: ScenarioMeta = {
    ...claimScenario(site, options.rows),
    tags: tagList(options.tags),
    groupCases: options.groupCases ?? true,
    site,
  };
  return { meta: { given } };
}
