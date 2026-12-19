// Playwright's results as Core takes them: each scenario test's last attempt, its projects as a
// parameter, and what Given.js refused.
import { stripVTControlCharacters } from 'node:util';
import {
  GivenError,
  isRefusal,
  posix,
  relPath,
  type RunnerError,
  type ScenarioResult,
  stackFrames,
  type Status,
} from '@given-js/core/adapter';
import type { Suite, TestCase, TestError, TestResult, TestStep } from '@playwright/test/reporter';
import {
  annotationOf,
  BEFORE_HOOKS,
  GIVEN_TAG,
  type GivenAnnotation,
  recordingOf,
  rowOnDescribe,
  SEPARATOR,
  stepKey,
} from './recording.ts';
import { withWorkerFixtures } from './worker-fixtures.ts';

/**
 * Every scenario's results, by test file and as the files declare them, project after project. Warns
 * of what it could not read to find the fixtures a scenario uses.
 */
export function scenarioResults(
  suite: Suite,
  root: string,
  warn: (message: string) => void,
): ScenarioResult[] {
  const tests = suite.allTests();
  const scenarios = tests.filter((test) => givenOf(test) !== null);
  const move = movesOf(scenarios);
  const reported = oncePerTest(scenarios, supportProjects(tests), root).flatMap((test) => {
    const given = givenOf(test);
    return given
      ? [{ test, scenario: toResult(test, given, move(test)), result: test.results.at(-1) }]
      : [];
  });
  // In report order, which says whose steps of a worker fixture every case shows.
  reported.sort((a, b) => byFile(a.scenario, b.scenario));
  return withWorkerFixtures(reported, tests, root, warn);
}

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

/**
 * A test that `--repeat-each` ran again, or every shard as part of a setup project, is one test: its
 * first run that failed, else its first.
 */
function oncePerTest(tests: TestCase[], inEveryShard: Set<string>, root: string): TestCase[] {
  const runs = Map.groupBy(tests, (test) => {
    const { file, describes, project } = placeOf(test);
    return JSON.stringify([project, file, ...describes, test.title]);
  });
  return [...runs.values()].flatMap((repeats) => {
    const indexes = new Set(repeats.map((test) => test.repeatEachIndex));
    const [first] = repeats;
    const { project } = first ? placeOf(first) : { project: '' };
    if (first && indexes.size < repeats.length && !inEveryShard.has(project)) {
      const where = project ? `the project "${project}"` : 'a project without a name';
      throw new GivenError(
        `"${nameOf(first, root)}" ran twice in ${where}. Give each project of the config a name of its own, and merge the shards of one run only: each of several full runs writes a report of its own.`,
      );
    }
    return repeats.find((test) => test.outcome() === 'unexpected') ?? first ?? [];
  });
}

/** The projects others depend on or clean up with, which Playwright runs in full in every shard. */
function supportProjects(tests: TestCase[]): Set<string> {
  const projects = new Set(tests.map((test) => test.parent.project()));
  return new Set(
    [...projects].flatMap((project) =>
      [project?.dependencies ?? [], project?.teardown ?? []].flat(),
    ),
  );
}

interface Place {
  file: string;
  /** The titled describes around the test, outermost first. */
  describes: string[];
  project: string;
}

// Read several times for each test, once the run has ended.
const places = new WeakMap<TestCase, Place>();
const givens = new WeakMap<TestCase, GivenAnnotation | null>();

function placeOf(test: TestCase): Place {
  let place = places.get(test);
  if (!place) {
    place = walkedPlace(test);
    places.set(test, place);
  }
  return place;
}

function walkedPlace(test: TestCase): Place {
  const place: Place = { file: test.location.file, describes: [], project: '' };
  for (let suite: Suite | undefined = test.parent; suite; suite = suite.parent) {
    if (suite.type === 'describe' && suite.title) place.describes.unshift(suite.title);
    // A helper may declare the test, whose own location is then the helper's file.
    if (suite.type === 'file' && suite.location) place.file = suite.location.file;
    if (suite.type === 'project') place.project = suite.title;
  }
  return place;
}

/** The test as a message names it. */
function nameOf(test: TestCase, root: string): string {
  const { file, describes } = placeOf(test);
  return [relPath(root, file), ...describes, test.title].join(SEPARATOR);
}

/** Moves a path from the checkout a test ran in to this one. */
type Move = (path: string) => string;

/**
 * Playwright moves its own paths when it merges shards of another checkout, not ours or a stack's. A
 * test that never started has no recording to say where it was, and takes another's move.
 */
function movesOf(tests: TestCase[]): (test: TestCase) => Move {
  const own = new Map<TestCase, Move>();
  // One for each checkout, however many tests ran there.
  const moves = new Map<string, Move>();
  for (const test of tests) {
    const recording = test.results.map(recordingOf).find((found) => found !== null);
    if (!recording) continue;
    const [from, to] = checkoutsOf(recording.file, placeOf(test).file);
    const key = JSON.stringify([from, to]);
    const move = moves.get(key) ?? moveBetween(from, to);
    moves.set(key, move);
    own.set(test, move);
  }
  const others: Move = (path) =>
    [...moves.values()].map((move) => move(path)).find((moved) => moved !== path) ?? path;
  return (test) => own.get(test) ?? others;
}

function givenOf(test: TestCase): GivenAnnotation | null {
  let given = givens.get(test);
  if (given === undefined) {
    given = annotationOf(test.annotations, test.location);
    givens.set(test, given);
  }
  return given;
}

/** What the paths of one file start with in two checkouts, up to where they read alike. */
function checkoutsOf(from: string, to: string): [string, string] {
  const [old, now] = [from.split(SLASH), to.split(SLASH)];
  let alike = 0;
  while (alike < old.length && old.at(-1 - alike) === now.at(-1 - alike)) alike++;
  const end = (parts: string[]) => parts.slice(0, parts.length - alike).join('/').length;
  return [from.slice(0, end(old)), to.slice(0, end(now))];
}

function moveBetween(from: string, to: string): Move {
  if (from === to) return (path) => path;
  const slash = to.includes('\\') ? '\\' : '/';
  return (path) => {
    const rest = path.slice(from.length);
    const inside = path.startsWith(from) && (rest === '' || SLASH.test(rest.charAt(0)));
    return inside ? to + rest.replaceAll(/[\\/]/g, slash) : path;
  };
}

const SLASH = /[\\/]/;

function toResult(test: TestCase, given: GivenAnnotation, move: Move): ScenarioResult {
  checkTitle(test, given);
  const { file, describes, project } = placeOf(test);
  const result = test.results.at(-1);
  const status = statusOf(test, result);
  const errors = (result?.errors ?? []).map((error) => toRunnerError(error, move));
  const { row } = given;
  const site = given.site && { ...given.site, file: move(given.site.file) };
  // The tests of one loop share their scenario(…) call; a test without a row is its own scenario.
  const shared = row && site ? [site.file, site.line, site.column] : [test.title];
  return {
    file,
    describes,
    title: test.title,
    meta: {
      scenarioId: JSON.stringify([...describes, ...shared]),
      tags: given.tags,
      groupCases: given.groupCases,
      title: row ? given.title : [{ literal: test.title }],
      site,
    },
    project,
    row,
    status,
    reason: status === 'skipped' ? reasonOf(test) : null,
    errors: errors.length > 0 || !FAILURES.has(status) ? errors : [unexplained(status)],
    durationMs: result?.duration ?? 0,
    recorded: (result && recordingOf(result)?.recorded) ?? null,
  };
}

/** A title that shows other values than its row would have the report show the row's. */
function checkTitle(test: TestCase, given: GivenAnnotation): void {
  const { filledTitle, groupCases } = given;
  if (!groupCases || filledTitle === null || filledTitle === test.title) return;
  throw new GivenError(
    `the title "${test.title}" shows other values than its row, which reads "${filledTitle}". Give the row the values the title shows, under the same names.`,
  );
}

function statusOf(test: TestCase, result: TestResult | undefined): Status {
  switch (result?.status) {
    case 'passed':
      return test.expectedStatus === 'failed' ? 'failed' : 'passed';
    case 'interrupted':
      return 'error';
    case 'failed':
    case 'timedOut':
      if (failedInHooks(result)) return 'error';
      return result.status === test.expectedStatus ? 'xfailed' : 'failed';
    default:
      // A test the global timeout cut off is skipped too, but it had begun.
      return began(result) && test.expectedStatus !== 'skipped' ? 'error' : 'skipped';
  }
}

function began(result: TestResult | undefined): boolean {
  return result !== undefined && result.steps.length > 0;
}

/** Whether only hooks and fixtures failed, so the body reached no verdict of its own. */
function failedInHooks(result: TestResult): boolean {
  const inHooks = new Set<string>();
  for (const { step } of hookSteps(result)) if (step.error) inHooks.add(errorKey(step.error));
  return inHooks.size > 0 && result.errors.every((error) => inHooks.has(errorKey(error)));
}

function errorKey(error: TestError): string {
  return error.stack ?? error.message ?? error.value ?? '';
}

/** Why a test was skipped; one that was to run never began: a hook, a serial test or a limit kept it. */
function reasonOf(test: TestCase): string | null {
  if (test.expectedStatus !== 'skipped') return 'did not run';
  const notes = test.annotations.filter((a) => a.type === 'skip' || a.type === 'fixme');
  return notes.findLast((note) => note.description)?.description ?? null;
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
    const phase = step.location && recording.mirrored[stepKey(step.title, step.location)];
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

/** Every step inside the hooks and fixtures Playwright runs before and after the test body. */
function hookSteps(result: TestResult): { step: TestStep; after: boolean }[] {
  return result.steps
    .filter((step) => step.category === 'hook')
    .flatMap((hook) => {
      const after = hook.title !== BEFORE_HOOKS;
      return withInner(hook).map((step) => ({ step, after }));
    });
}

function withInner(step: TestStep): TestStep[] {
  return [step, ...step.steps.flatMap(withInner)];
}

const FAILURES = new Set<Status>(['failed', 'error']);

/** Playwright adds no error to an interrupted test, nor to a `test.fail` that passed. */
function unexplained(status: Status): RunnerError {
  const message = status === 'error' ? 'Interrupted.' : 'Expected to fail, but passed.';
  return { ...NO_ERROR, message };
}

const NO_ERROR: RunnerError = { name: 'Error', message: '', frames: [], diff: null, cause: null };

function toRunnerError(error: TestError, move: Move): RunnerError {
  const frames = stackFrames(stripVTControlCharacters(error.stack ?? ''));
  return {
    ...NO_ERROR,
    ...named(error),
    frames: frames.map((frame) => ({ ...frame, file: move(frame.file) })),
    cause: error.cause ? toRunnerError(error.cause, move) : null,
  };
}

/** Playwright hands over an error's name in front of its message; a timeout has none. */
function named(error: TestError): { name: string; message: string } {
  const text = stripVTControlCharacters(error.message ?? error.value ?? '');
  const [, name, message] = /^([A-Z]\w*): ([\s\S]*)$/.exec(text) ?? [];
  return { name: name ?? NO_ERROR.name, message: message ?? text };
}

function byFile(a: ScenarioResult, b: ScenarioResult): number {
  const [x, y] = [posix(a.file), posix(b.file)];
  return x < y ? -1 : x > y ? 1 : 0;
}
