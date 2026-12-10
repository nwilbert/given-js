// What crosses from the processes that load and run the tests to the reporter: each scenario's
// annotation, and each attempt's recording in an attachment.
import type { CallSite, CapturedCase, CaseRow, DeclaredTitle } from '@given-js/core';

/**
 * The annotation that marks a scenario, and the attachment that carries its recording. Playwright's
 * HTML report leaves out a name starting with `_`.
 */
export const RESERVED = '_given';

/** What `--grep` selects every scenario by. */
export const GIVEN_TAG = '@given';

/** What the annotation says of a scenario. A test skipped before it starts has nothing else. */
export interface GivenAnnotation {
  /** Finds the row's own values in the process that made the annotation. */
  key: number;
  tags: string[];
  groupCases: boolean;
  /** The `scenario(…)` call. */
  site: CallSite | null;
  /** The declared title, read for a test with a row: null when it is no literal. */
  title: DeclaredTitle | null;
  row: CaseRow | null;
  /** The test's title as the row fills the declared one; null when only the test file can tell. */
  filledTitle: string | null;
}

export function annotationOf(
  annotations: readonly { type: string; description?: string }[],
): GivenAnnotation | null {
  const description = annotations.find((a) => a.type === RESERVED)?.description;
  return description === undefined ? null : (JSON.parse(description) as GivenAnnotation);
}

export interface Recording {
  /** The test file where the test ran, which may be another checkout than the one merging shards. */
  file: string;
  recorded: CapturedCase | null;
  /** Which steps of Playwright's step tree are Given.js's, each as `stepKey` names it. */
  mirrored: string[];
}

/** A step of Playwright's tree, by what merging shards leaves as it is: a file's path it rewrites. */
export function stepKey(title: string, site: { line: number; column: number }): string {
  return `${title}\0${String(site.line)}:${String(site.column)}`;
}
