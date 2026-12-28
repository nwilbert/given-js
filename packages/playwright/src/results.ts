// Playwright's results as Core takes them: each scenario test's last attempt, its projects as a
// parameter.
import { stripVTControlCharacters } from 'node:util';
import {
  comparePaths,
  GivenError,
  resolvedTitle,
  type RunnerError,
  type ScenarioResult,
  stackFrames,
  type Status,
  type TitlePiece,
} from '@given-js/core/adapter';
import type { Suite, TestCase, TestError, TestResult } from '@playwright/test/reporter';
import { type Move, movesOf } from './checkouts.ts';
import { type GivenAnnotation, recordingOf } from './recording.ts';
import { failedInHooks, givenOf, named, nameOf, placeOf, setupPassed } from './test-cases.ts';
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
  reported.sort((a, b) => comparePaths(a.scenario.file, b.scenario.file));
  return withWorkerFixtures(reported, tests, root, warn);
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

function toResult(test: TestCase, given: GivenAnnotation, move: Move): ScenarioResult {
  const title = titleOf(test, given);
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
      title,
      site,
    },
    project,
    row,
    status,
    reason: status === 'skipped' ? reasonOf(test) : null,
    setupPassed: result !== undefined && setupPassed(result),
    errors: errors.length > 0 || !FAILURES.has(status) ? errors : [unexplained(status)],
    durationMs: result?.duration ?? 0,
    recorded: (result && recordingOf(result)?.recorded) ?? null,
  };
}

/** The declared title, its term refs resolved. A test without a row has its own, however declared. */
function titleOf(test: TestCase, given: GivenAnnotation): TitlePiece[] | null {
  const { row, filledTitle, groupCases } = given;
  const title = resolvedTitle(given.title, [test.title], row !== null);
  if (!row) return title ?? [{ literal: test.title }];
  // A title that shows other values than its row would have the report show the row's. One whose term
  // refs were dropped names something else than its row, which grouping refuses.
  if (groupCases && title === given.title && filledTitle !== null && filledTitle !== test.title) {
    throw new GivenError(
      `the title "${test.title}" shows other values than its row, which reads "${filledTitle}". Give the row the values the title shows, under the same names.`,
    );
  }
  return title;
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

/** Why a test was skipped; one that was to run never began: a hook, a serial test or a limit kept it. */
function reasonOf(test: TestCase): string | null {
  if (test.expectedStatus !== 'skipped') return 'did not run';
  const notes = test.annotations.filter((a) => a.type === 'skip' || a.type === 'fixme');
  return notes.findLast((note) => note.description)?.description ?? null;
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
