// A stand-in for Core's recorder: just enough to see where each step, error and soft failure lands.
import type { RunnerTestCase, RunnerTestSuite } from 'vitest';

export type Phase = 'setup' | 'body' | 'teardown';

export interface Attempt {
  test: RunnerTestCase;
  phase: Phase;
  shared: string[];
  steps: { text: string; phase: Phase; errors: number }[];
  errorsBeforeSteps: number;
  start: number;
  counted: number;
  bodyStarted: boolean;
  errorsAtFinish?: number;
}

export interface GivenMeta {
  shared: string[];
  steps: { text: string; phase: Phase; errors: number }[];
  errorsBeforeSteps: number;
  bodyStarted: boolean;
  errorsBeforeTeardown: number;
  errorsInTeardown: number;
}

interface State {
  attempt: Attempt | undefined;
  suites: RunnerTestSuite[];
  shared: Map<string, string[]>;
  childrenStarted: Set<string>;
  warnings: string[];
}

declare global {
  var __givenSpike: State | undefined;
}

// The runner is loaded once per worker and each test file gets its own copy of this module, so the
// state lives on the global object.
export const state: State = (globalThis.__givenSpike ??= {
  attempt: undefined,
  suites: [],
  shared: new Map(),
  childrenStarted: new Set(),
  warnings: [],
});

export function Given(text: string): void {
  const attempt = state.attempt;
  if (attempt) {
    if (attempt.phase === 'teardown') throw new Error(`step "${text}" after the test body`);
    attribute(attempt);
    attempt.steps.push({ text, phase: attempt.phase, errors: 0 });
    return;
  }
  const suite = state.suites.at(-1);
  if (suite) {
    // Once a block's first child has started, its beforeAll hooks are over and only afterAll is left.
    if (state.childrenStarted.has(suite.id)) throw new Error(`step "${text}" in an afterAll hook`);
    const steps = state.shared.get(suite.id) ?? [];
    steps.push(text);
    state.shared.set(suite.id, steps);
    return;
  }
  state.warnings.push(`step "${text}" outside any test or suite`);
}

// Errors the task gained since the last step opened belong to the step open until now.
export function attribute(attempt: Attempt): void {
  const count = errorCount(attempt.test);
  const added = count - attempt.counted;
  const open = attempt.steps.at(-1);
  if (open) open.errors += added;
  else attempt.errorsBeforeSteps += added;
  attempt.counted = count;
}

export function errorCount(test: RunnerTestCase): number {
  return test.result?.errors?.length ?? 0;
}

export function sharedStepsFor(test: RunnerTestCase): string[] {
  const chain: RunnerTestSuite[] = [];
  for (let s: RunnerTestSuite | undefined = test.suite; s; s = s.suite) chain.unshift(s);
  if (chain[0] !== test.file) chain.unshift(test.file);
  return chain.flatMap((s) => state.shared.get(s.id) ?? []);
}
