// What crosses from the processes that load and run the tests to the reporter: each scenario's
// annotation, and each attempt's recording in an attachment.
import type { CallSite, CapturedCase, CaseRow, Phase, TitlePiece } from '@given-js/core/adapter';
import type { TestResult } from '@playwright/test/reporter';

/**
 * The annotation that marks a scenario, and the attachment that carries its recording. Playwright's
 * HTML report leaves out a name starting with `_`.
 */
export const RESERVED = '_given';

/** What `--grep` selects every scenario by. */
export const GIVEN_TAG = '@given';

/** The step under which Playwright runs the hooks and sets up the fixtures before a test's body. */
export const BEFORE_HOOKS = 'Before Hooks';

/** What Playwright joins a test's full name with. */
export const SEPARATOR = ' › ';

/** What the annotation says of a scenario. A test skipped before it starts has nothing else. */
export interface GivenAnnotation {
  /** Finds the row's own values in the process that made the annotation. */
  key: number;
  tags: string[];
  groupCases: boolean;
  /** The `scenario(…)` call. */
  site: CallSite | null;
  /** The declared title, read for a test with a row: null when it is no literal. */
  title: TitlePiece[] | null;
  row: CaseRow | null;
  /** The test's title as the row fills the declared one; null when only the test file can tell. */
  filledTitle: string | null;
}

/** Where Playwright declared a test or describe, which it gives the annotations of its details. */
export interface Declared {
  line: number;
  column: number;
}

interface Annotation {
  type: string;
  description?: string;
  location?: Declared;
}

/**
 * The test's own scenario(…), with the tags of those on the describes around it. A test without
 * one has the innermost describe's, but not its row: a row is a test's own.
 */
export function annotationOf(
  annotations: readonly Annotation[],
  test: Declared,
): GivenAnnotation | null {
  const given = ours(annotations);
  // Playwright lists a describe's annotations before its tests'.
  const innermost = given.at(-1)?.given;
  if (!innermost) return null;
  const tags = [...new Set(given.flatMap((each) => each.given.tags))];
  const own = given.find(({ location }) => declaredAt(location, test))?.given;
  return own ? { ...own, tags } : { ...innermost, tags, row: null, title: null, filledTitle: null };
}

/** Whether a describe around the test has a scenario(…) with a row, which is a test's own. */
export function rowOnDescribe(annotations: readonly Annotation[], test: Declared): boolean {
  return ours(annotations).some(
    ({ given, location }) => given.row !== null && !declaredAt(location, test),
  );
}

function ours(
  annotations: readonly Annotation[],
): { given: GivenAnnotation; location: Declared | undefined }[] {
  return annotations.flatMap(({ type, description, location }) =>
    type === RESERVED && description
      ? [{ given: JSON.parse(description) as GivenAnnotation, location }]
      : [],
  );
}

function declaredAt(location: Declared | undefined, test: Declared): boolean {
  return location?.line === test.line && location.column === test.column;
}

export interface Recording {
  /** The test file where the test ran, which may be another checkout than the one merging shards. */
  file: string;
  recorded: CapturedCase | null;
  /** The phase of each step of Given.js's in Playwright's step tree, by its `stepKey`. */
  mirrored: Record<string, Phase>;
}

// The reporter reads each several times, with whatever the test attached to its steps.
const recordings = new WeakMap<TestResult, Recording | null>();

export function recordingOf(result: TestResult): Recording | null {
  let recording = recordings.get(result);
  if (recording === undefined) {
    const body = result.attachments.find((attachment) => attachment.name === RESERVED)?.body;
    recording = body ? (JSON.parse(body.toString()) as Recording) : null;
    recordings.set(result, recording);
  }
  return recording;
}

/** A step of Playwright's tree, by what merging shards leaves as it is: a file's path it rewrites. */
export function stepKey(title: string, site: { line: number; column: number }): string {
  return `${title}\0${String(site.line)}:${String(site.column)}`;
}
