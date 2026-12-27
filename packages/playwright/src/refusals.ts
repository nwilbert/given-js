// What Given.js refused in the workers, and what only the reporter can refuse.
import { isRefusal } from '@given-js/core/adapter';
import type { Suite, TestCase, TestError, TestResult } from '@playwright/test/reporter';
import { GIVEN_TAG, recordingOf, rowOnDescribe, stepKey } from './recording.ts';
import { failedInHooks, givenOf, hookSteps, named, nameOf } from './test-cases.ts';

/**
 * What Given.js refused, each with where: in every attempt, so that a retry that passed or a
 * `test.fail` that swallowed one still fails the run.
 */
export function refusalsIn(suite: Suite, root: string): string[] {
  const refusals = new Set<string>();
  for (const test of suite.allTests()) {
    const where = nameOf(test, root);
    const scenario = givenOf(test) !== null;
    if (!scenario && test.tags.includes(GIVEN_TAG)) {
      refusals.add(
        `a test with scenario(…) lost its annotation, which its own annotation option replaced. Keep both: annotation: [scenario().annotation, { … }]. (${where})`,
      );
    }
    if (rowOnDescribe(test.annotations, test.location)) {
      refusals.add(
        `a row on a test.describe's scenario(…), which only a test's own takes. Give each test in the describe a scenario({ row }) of its own. (${where})`,
      );
    }
    for (const result of test.results) {
      const found = [
        ...result.errors.map(refusalOf).filter((refusal) => refusal !== null),
        ...(scenario ? recordingRefusals(test, result) : []),
      ];
      for (const refusal of found) refusals.add(`${refusal} (${where})`);
    }
  }
  return [...refusals];
}

/** The message of a GivenError, which a worker hands over as text. */
export function refusalOf(error: TestError): string | null {
  const { name, message } = named(error);
  return isRefusal({ name }) ? message : null;
}

/** What no step could refuse as it ran, since no fixture knows whether a hook runs. */
function recordingRefusals(test: TestCase, result: TestResult): string[] {
  const recording = recordingOf(result);
  if (!recording) {
    const { status } = result;
    // Not another failure: a broken beforeAll keeps the fixture from running, and so does a crash.
    const known = status === 'failed' && status === test.expectedStatus && !failedInHooks(result);
    return status === 'passed' || known
      ? [
          "a test with scenario(…) ran without Given.js's fixture, so its steps went unrecorded. Import test from @given-js/playwright.",
        ]
      : [];
  }
  return hookSteps(result).flatMap(({ step, after }) => {
    const at = recording.mirrored.indexOf(stepKey(step.title, step.location));
    const phase = recording.recorded?.steps[at]?.phase;
    if (!phase) return [];
    if (after) {
      return [
        `a step ("${step.title}") after the test body, in an afterEach hook or a fixture's teardown. Narrate setup in a before hook and the rest in the test body.`,
      ];
    }
    if (phase === 'given') return [];
    return [
      `a step ("${step.title}") before the test body, in a beforeEach hook or a fixture. Setup narrates given steps only: Given\`…\`.`,
    ];
  });
}
