// Playwright's results as Core takes them: each scenario test's last attempt, its projects as a
// parameter, and what Given.js refused.
import { stripVTControlCharacters } from 'node:util';
import {
  type CaseRow,
  GivenError,
  invariant,
  relPath,
  type RunnerError,
  type ScenarioResult,
  scenarioKey,
  stackFrames,
  type Status,
} from '@given-js/core';
import type { Suite, TestCase, TestError, TestResult, TestStep } from '@playwright/test/reporter';
import {
  annotationOf,
  GIVEN_TAG,
  type GivenAnnotation,
  type Recording,
  RESERVED,
  stepKey,
} from './recording.ts';

/** Every scenario's results, by test file and as the files declare them, project after project. */
export function scenarioResults(suite: Suite, root: string): ScenarioResult[] {
  const tests = suite.allTests();
  const move = movesOf(tests);
  const results = oncePerTest(tests, root).flatMap((test) => {
    const given = annotationOf(test.annotations);
    return given ? [toResult(test, given, move(test))] : [];
  });
  const scenarios = Map.groupBy(results.sort(byFile), scenarioKey);
  for (const cases of scenarios.values()) {
    alignRows(cases);
    addProjects(cases);
  }
  return results;
}

/**
 * What Given.js refused, each with where: in every attempt, so that a retry that passed or a
 * `test.fail` that swallowed one still fails the run.
 */
export function refusalsIn(suite: Suite, root: string): string[] {
  const refusals = new Set<string>();
  for (const test of suite.allTests()) {
    const where = nameOf(test, root);
    const scenario = annotationOf(test.annotations) !== null;
    if (!scenario && test.tags.includes(GIVEN_TAG)) {
      refusals.add(
        `a test with scenario(…) lost its annotation, which its own annotation option replaced. Keep both: annotation: [scenario().annotation, { … }]. (${where})`,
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
  return name === 'GivenError' ? message : null;
}

/** A test that `--repeat-each` ran again is one test: its first repeat that failed, else its first. */
function oncePerTest(tests: TestCase[], root: string): TestCase[] {
  const runs = Map.groupBy(tests, (test) => {
    const { file, describes, project } = placeOf(test);
    return JSON.stringify([project, file, ...describes, test.title]);
  });
  return [...runs.values()].flatMap((repeats) => {
    const indexes = new Set(repeats.map((test) => test.repeatEachIndex));
    const [first] = repeats;
    if (first && indexes.size < repeats.length) {
      const { project } = placeOf(first);
      const where = project ? `the project "${project}"` : 'a project without a name';
      throw new GivenError(
        `"${nameOf(first, root)}" ran twice in ${where}. Give each project of the config a name of its own, and merge the shards of one run only: each of several full runs writes a report of its own.`,
      );
    }
    return repeats.find((test) => test.outcome() === 'unexpected') ?? first ?? [];
  });
}

interface Place {
  file: string;
  /** The titled describes around the test, outermost first. */
  describes: string[];
  project: string;
}

function placeOf(test: TestCase): Place {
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
  return [relPath(root, file), ...describes, test.title].join(' › ');
}

/** Moves a path from the checkout a test ran in to this one. */
type Move = (path: string) => string;

/**
 * Merging shards that ran in another checkout, Playwright moves the paths of its own tests, and
 * leaves ours and those of a stack. A test's recording says where its file was. A test that never
 * started has none, and takes another's move.
 */
function movesOf(tests: TestCase[]): (test: TestCase) => Move {
  const own = new Map<TestCase, Move>();
  for (const test of tests) {
    const recording = test.results.map(recordingOf).find((found) => found !== null);
    if (recording) own.set(test, moveOf(recording.file, placeOf(test).file));
  }
  const moves = [...own.values()];
  const others: Move = (path) =>
    moves.map((move) => move(path)).find((moved) => moved !== path) ?? path;
  return (test) => own.get(test) ?? others;
}

function moveOf(from: string, to: string): Move {
  if (from === to) return (path) => path;
  const old = from.split(SEPARATOR);
  const now = to.split(SEPARATOR);
  while (old.length > 0 && old.at(-1) === now.at(-1)) {
    old.pop();
    now.pop();
  }
  const separator = to.includes('\\') ? '\\' : '/';
  return (path) => {
    const parts = path.split(SEPARATOR);
    if (!old.every((part, i) => part === parts[i])) return path;
    return [...now, ...parts.slice(old.length)].join(separator);
  };
}

const SEPARATOR = /[\\/]/;

function toResult(test: TestCase, given: GivenAnnotation, move: Move): ScenarioResult {
  checkTitle(test, given);
  const { file, describes, project } = placeOf(test);
  const result = test.results.at(-1);
  const status = statusOf(test, result);
  const [first, ...further] = (result?.errors ?? []).map((error) => toRunnerError(error, move));
  const clean = status === 'passed' || status === 'skipped' || status === 'xfailed';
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
      title: row ? (given.title?.title ?? null) : test.title,
      titlePieces: row ? (given.title?.pieces ?? []) : [{ literal: test.title }],
      site,
      rowKeys: row ? Object.keys(row.cells) : null,
    },
    project,
    row,
    status,
    reason: status === 'skipped' ? reasonOf(test) : null,
    error: clean ? null : (first ?? unexplained(status)),
    further: clean ? [] : further,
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

function recordingOf(result: TestResult): Recording | null {
  const body = result.attachments.find((attachment) => attachment.name === RESERVED)?.body;
  return body ? (JSON.parse(body.toString()) as Recording) : null;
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
  const ours = new Set(recording.mirrored);
  return hookSteps(result).flatMap(({ step, after }) => {
    if (!step.location || !ours.has(stepKey(step.title, step.location))) return [];
    if (after) {
      return [
        `a step ("${step.title}") after the test body, in an afterEach hook or a fixture's teardown. Narrate setup in a before hook and the rest in the test body.`,
      ];
    }
    if (step.title.startsWith('Given ')) return [];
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
      const after = hook.title !== 'Before Hooks';
      return withInner(hook).map((step) => ({ step, after }));
    });
}

function withInner(step: TestStep): TestStep[] {
  return [step, ...step.steps.flatMap(withInner)];
}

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

/** Holds the rows of one loop to the first one's keys, in its order, as `cases(…)` does. */
function alignRows(cases: ScenarioResult[]): void {
  const keys = cases[0]?.meta.rowKeys;
  if (!keys || !grouped(cases)) return;
  for (const { row, meta } of cases) {
    invariant(row, 'a row of a loop without its cells');
    const { cells } = row;
    if (Object.keys(cells).length !== keys.length || !keys.every((key) => key in cells)) {
      throw new GivenError(
        `the rows of "${meta.title ?? ''}" have different keys (${keys.join(', ')}, then ${Object.keys(cells).join(', ')}). Give every row the same keys, which become the parameter table’s columns.`,
      );
    }
    row.cells = Object.fromEntries(keys.map((key) => [key, cells[key] ?? '']));
    meta.rowKeys = keys;
  }
}

/** A scenario that ran in several projects takes the project as its first parameter. */
function addProjects(cases: ScenarioResult[]): void {
  if (new Set(cases.map((c) => c.project)).size < 2) return;
  for (const c of cases) {
    const project = c.project ?? '';
    if (c.row && 'project' in c.row.cells) {
      throw new GivenError(
        `a row of "${c.meta.title ?? c.title}" has the key project, which is the column of the project its tests ran in. Rename the row key.`,
      );
    }
    const own: CaseRow = c.row ?? { cells: {}, customId: null, index: 0 };
    c.row = {
      ...own,
      cells: { project, ...own.cells },
      customId: own.customId === null ? null : `${project}, ${own.customId}`,
    };
    c.meta.rowKeys = Object.keys(c.row.cells);
  }
}

/** Whether the cases share one parameter table, as grouping decides it. */
function grouped(cases: ScenarioResult[]): boolean {
  return cases.every(({ meta }) => meta.groupCases && meta.title !== null);
}

function byFile(a: ScenarioResult, b: ScenarioResult): number {
  return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
}
