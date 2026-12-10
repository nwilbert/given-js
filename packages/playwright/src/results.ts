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
  type GivenAnnotation,
  type Recording,
  RESERVED,
  stepKey,
} from './recording.ts';

/** Every scenario's results, by test file and as the files declare them, project after project. */
export function scenarioResults(suite: Suite): ScenarioResult[] {
  const results = oncePerTest(suite.allTests()).flatMap((test) => {
    const given = annotationOf(test.annotations);
    return given ? [toResult(test, given)] : [];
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
    const { file, describes } = placeOf(test);
    const where = [relPath(root, file), ...describes, test.title].join(' › ');
    const scenario = annotationOf(test.annotations) !== null;
    for (const result of test.results) {
      const found = [
        ...result.errors.map(refusalOf).filter((refusal) => refusal !== null),
        ...(scenario ? recordingRefusals(result) : []),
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
function oncePerTest(tests: TestCase[]): TestCase[] {
  const runs = Map.groupBy(tests, (test) => {
    const { file, describes, project } = placeOf(test);
    return JSON.stringify([project, file, ...describes, test.title]);
  });
  return [...runs.values()].flatMap((repeats) => {
    const indexes = new Set(repeats.map((test) => test.repeatEachIndex));
    const [first] = repeats;
    if (first && indexes.size < repeats.length) {
      const { file, describes } = placeOf(first);
      throw new GivenError(
        `"${[file, ...describes, first.title].join(' › ')}" ran in two of the merged runs. merge-reports joins the shards of one run; write a report for each of several full runs.`,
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

function toResult(test: TestCase, given: GivenAnnotation): ScenarioResult {
  const { file, describes, project } = placeOf(test);
  const result = test.results.at(-1);
  const status = statusOf(test, result);
  const [first, ...further] = (result?.errors ?? []).map(toRunnerError);
  const clean = status === 'passed' || status === 'skipped' || status === 'xfailed';
  const { site, row } = given;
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
      return 'skipped';
  }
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
function recordingRefusals(result: TestResult): string[] {
  const recording = recordingOf(result);
  if (!recording) {
    return result.status === 'passed'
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

function toRunnerError(error: TestError): RunnerError {
  return {
    ...NO_ERROR,
    ...named(error),
    frames: stackFrames(stripVTControlCharacters(error.stack ?? '')),
    cause: error.cause ? toRunnerError(error.cause) : null,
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
