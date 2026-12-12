// A worker-scoped fixture is set up once per worker, inside the first test that uses it, and its
// given steps are recorded there alone. The cases of one scenario run the same code, so the others
// get them too, as pytest-given grafts a module-scoped fixture's steps into every test using it.
import { type CapturedStep, scenarioKey, type ScenarioResult, stepTitle } from '@given-js/core';
import type { TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import { type Recording, recordingOf, stepKey } from './recording.ts';

/** A scenario's case and the attempt it reports. */
export interface ReportedCase {
  scenario: ScenarioResult;
  result: TestResult | undefined;
}

/** The scenarios' results, each worker fixture's steps in every case of a scenario that used it. */
export function withWorkerFixtures(reported: ReportedCase[], tests: TestCase[]): ScenarioResult[] {
  const workers = workersOf(tests);
  const scenarios = Map.groupBy(reported, ({ scenario }) => scenarioKey(scenario));
  const replayed = new Map<ScenarioResult, CapturedStep[]>();
  for (const cases of scenarios.values()) {
    for (const [scenario, steps] of replayedSteps(cases, workers)) replayed.set(scenario, steps);
  }
  return reported.map(({ scenario }) => {
    const steps = replayed.get(scenario);
    return steps && scenario.recorded
      ? { ...scenario, recorded: { ...scenario.recorded, steps } }
      : scenario;
  });
}

/** When each worker set each fixture up, and the steps that were recorded then. */
type Workers = Map<number, Map<string, { start: number; steps: CapturedStep[] }>>;

function workersOf(tests: TestCase[]): Workers {
  const workers: Workers = new Map();
  for (const result of tests.flatMap((test) => test.results)) {
    const setups = workers.get(result.workerIndex) ?? new Map<string, never>();
    workers.set(result.workerIndex, setups);
    const start = result.startTime.getTime();
    for (const [fixture, steps] of setupsIn(result)) {
      const earlier = setups.get(fixture);
      if (!earlier || start < earlier.start) setups.set(fixture, { start, steps });
    }
  }
  return workers;
}

interface Setup {
  steps: CapturedStep[];
  /** The case that narrated them, whose other steps say where they belong. */
  owner: ScenarioResult;
}

/** The steps of every case, once one of them lacks a fixture its worker had set up before. */
function* replayedSteps(
  cases: ReportedCase[],
  workers: Workers,
): Generator<[ScenarioResult, CapturedStep[]]> {
  const narrated = new Map<string, Setup>();
  const own = new Map<ScenarioResult, Map<string, CapturedStep[]>>();
  for (const { scenario, result } of cases) {
    const setups = result ? setupsIn(result) : new Map<string, CapturedStep[]>();
    own.set(scenario, setups);
    for (const [fixture, steps] of setups) {
      if (steps.length > 0 && !narrated.has(fixture))
        narrated.set(fixture, { steps, owner: scenario });
    }
  }
  const stepsFor = ({ scenario, result }: ReportedCase, fixture: string, setup: Setup) => {
    const recorded = own.get(scenario)?.get(fixture);
    if (recorded || !result) return recorded;
    const earlier = workers.get(result.workerIndex)?.get(fixture);
    if (!earlier || earlier.start > result.startTime.getTime()) return undefined;
    // A test without scenario(…) recorded nothing, so another case says what the fixture narrates.
    return earlier.steps.length > 0 ? earlier.steps : setup.steps;
  };
  const shared = [...narrated].filter(([fixture, setup]) =>
    cases.some((each) => !own.get(each.scenario)?.has(fixture) && stepsFor(each, fixture, setup)),
  );
  if (shared.length === 0) return;
  // Their steps come out of every case and go back in at one place, in one order.
  const othersOf = (scenario: ScenarioResult) => {
    const moved = new Set(shared.flatMap(([fixture]) => own.get(scenario)?.get(fixture) ?? []));
    return { steps: scenario.recorded?.steps ?? [], moved };
  };
  const places = shared.map(([fixture, setup]) => {
    const { steps, moved } = othersOf(setup.owner);
    const before = steps.slice(
      0,
      steps.findIndex((step) => setup.steps.includes(step)),
    );
    return { fixture, setup, at: before.filter((step) => !moved.has(step)).length };
  });
  for (const each of cases) {
    const { steps, moved } = othersOf(each.scenario);
    const others = steps.filter((step) => !moved.has(step));
    const placed = (at: number) =>
      places
        .filter((place) => place.at === at)
        .flatMap(({ fixture, setup }) => stepsFor(each, fixture, setup) ?? []);
    // A case that stopped before a fixture's place keeps the steps it recorded itself.
    const beyond = places
      .filter((place) => place.at > others.length)
      .flatMap(({ fixture }) => own.get(each.scenario)?.get(fixture) ?? []);
    yield [
      each.scenario,
      [...others.flatMap((step, i) => [...placed(i), step]), ...placed(others.length), ...beyond],
    ];
  }
}

/** The fixtures a test set up before its body, each with the given steps it recorded. */
function setupsIn(result: TestResult): Map<string, CapturedStep[]> {
  const setups = new Map<string, CapturedStep[]>();
  const recording = recordingOf(result);
  // The steps of hooks come first, in the order Playwright's step tree lists them.
  const recorded = [...(recording?.recorded?.steps ?? [])];
  const mirrored = recording?.mirrored ?? {};
  const visit = (step: TestStep, around: string | null): void => {
    const fixture = step.category === 'fixture' ? fixtureKey(step) : around;
    const steps = fixture === null ? [] : (setups.get(fixture) ?? []);
    if (fixture !== null) setups.set(fixture, steps);
    const [next] = recorded;
    // Found as the hook refusals find it; the steps inside it are its own, a helper's.
    if (next && isMirrored(step, next, mirrored)) {
      steps.push(next);
      recorded.shift();
      return;
    }
    for (const inner of step.steps) visit(inner, fixture);
  };
  for (const step of result.steps) if (step.title === 'Before Hooks') visit(step, null);
  return setups;
}

/** Whether `step` of Playwright's tree is the mirror of the recorded step `next`. */
function isMirrored(step: TestStep, next: CapturedStep, mirrored: Recording['mirrored']): boolean {
  const title = stepTitle(next.phase, next.narration);
  if (step.title !== title) return false;
  // A step whose call site could not be captured was mirrored without a location.
  return !step.location || mirrored[stepKey(title, step.location)] === next.phase;
}

function fixtureKey({ title, location }: TestStep): string {
  return JSON.stringify([title, location?.file, location?.line, location?.column]);
}
