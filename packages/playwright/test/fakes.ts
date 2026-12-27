// Playwright's reporter objects, as far as the adapter reads them.
import type {
  FullConfig,
  FullProject,
  Suite,
  TestCase,
  TestError,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import { scenario, type ScenarioDetails, type ScenarioOptions } from '../src/scenario.ts';
import { type Recording, RESERVED } from '../src/recording.ts';

export interface FakeTest {
  title: string;
  /** Null for a test without `scenario(…)`. */
  details?: ReturnType<typeof scenario> | null;
  /** The `scenario(…)` of the describe around the test. */
  describeDetails?: ReturnType<typeof scenario>;
  options?: ScenarioOptions;
  describes?: string[];
  file?: string;
  project?: string;
  /** The projects this one needs, and the one that cleans up after it. */
  dependencies?: string[];
  teardown?: string;
  repeatEachIndex?: number;
  expectedStatus?: TestCase['expectedStatus'];
  annotations?: TestCase['annotations'];
  tags?: string[];
  outcome?: ReturnType<TestCase['outcome']>;
  results?: TestResult[];
  /** Where the test was declared. */
  location?: TestCase['location'];
}

/**
 * Stands in for the `test(…)` or `test.describe(…)` call that takes `details`, since `scenario(…)`
 * refuses a call no other call takes.
 */
export function declared(details: ScenarioDetails): ScenarioDetails {
  return details;
}

export function fakeTest(fake: FakeTest): TestCase {
  const { title, project = '', file = 'C:/suite/coffee.spec.ts' } = fake;
  const root = { type: 'root', title: '' } as Suite;
  const { dependencies = [], teardown } = fake;
  const configured = { name: project, dependencies, teardown } as FullProject;
  const inProject = { project: () => configured };
  let parent = { ...inProject, type: 'project', title: project, parent: root } as Suite;
  const outer = { file, line: 1, column: 1 };
  parent = {
    ...inProject,
    type: 'file',
    title: 'coffee.spec.ts',
    location: outer,
    parent,
  } as Suite;
  for (const describe of fake.describes ?? []) {
    parent = { ...inProject, type: 'describe', title: describe, location: outer, parent } as Suite;
  }
  // Playwright gives a details annotation the location of the test or describe it declares.
  const location = fake.location ?? { file, line: 9, column: 3 };
  const details = fake.details === undefined ? declared(scenario(fake.options)) : fake.details;
  const annotations = [
    ...(fake.describeDetails ? [{ ...fake.describeDetails.annotation, location: outer }] : []),
    ...(details ? [{ ...details.annotation, location }] : []),
    ...(fake.annotations ?? []),
  ];
  return {
    title,
    parent,
    location,
    annotations,
    tags: fake.tags ?? details?.tag ?? [],
    expectedStatus: fake.expectedStatus ?? 'passed',
    repeatEachIndex: fake.repeatEachIndex ?? 0,
    results: fake.results ?? [fakeResult()],
    outcome: () => fake.outcome ?? 'expected',
  } as TestCase;
}

export function fakeResult(
  result: Partial<TestResult> = {},
  recording: Recording | null = { file: 'C:/suite/coffee.spec.ts', recorded: null, mirrored: [] },
): TestResult {
  const body = Buffer.from(JSON.stringify(recording));
  return {
    status: 'passed',
    duration: 5,
    workerIndex: 0,
    startTime: new Date(0),
    errors: [],
    steps: [],
    attachments: recording ? [{ name: RESERVED, contentType: 'application/json', body }] : [],
    ...result,
  } as TestResult;
}

export function fakeStep(
  category: string,
  title: string,
  step: {
    steps?: TestStep[];
    error?: TestError;
    line?: number;
    location?: TestStep['location'];
  } = {},
): TestStep {
  const { steps = [], error, line } = step;
  const location =
    step.location ?? (line === undefined ? undefined : { file: 'x', line, column: 1 });
  return { category, title, steps, error, location } as TestStep;
}

export function fakeSuite(...tests: TestCase[]): Suite {
  return { allTests: () => tests } as Suite;
}

export function fakeConfig(config: Partial<FullConfig> = {}): FullConfig {
  return { version: '1.65.0', shard: null, reporter: [], ...config } as FullConfig;
}
