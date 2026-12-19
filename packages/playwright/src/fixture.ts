import {
  type CallSite,
  configure,
  enterBody,
  finishTest,
  forgetFiles,
  type Phase,
  startTest,
  type StepMirror,
} from '@given-js/core';
import {
  type PlaywrightTestArgs,
  type PlaywrightTestOptions,
  type PlaywrightWorkerArgs,
  type PlaywrightWorkerOptions,
  test as base,
  type TestInfo,
  type TestType,
} from '@playwright/test';
import { annotationOf, type Recording, RESERVED, SEPARATOR, stepKey } from './recording.ts';
import { rowOf } from './scenario.ts';

/** The parts of a TestInfo the recording takes. */
export type RecordedTest = Pick<
  TestInfo,
  'annotations' | 'attachments' | 'column' | 'errors' | 'file' | 'line' | 'testId' | 'titlePath'
>;

let mirrored: Recording['mirrored'] = {};
let lastFile: string | null = null;

/** Shows each step in Playwright's own step tree, at the line that wrote it. */
export const stepMirror: StepMirror = {
  // Unawaited and empty: a step line takes no callback, so it can only mark where its step began.
  line(phase, title, site) {
    void base.step(title, () => undefined, located(phase, title, site));
  },
  helper<T>(phase: Phase, title: string, site: CallSite | null, fn: () => T): Promise<Awaited<T>> {
    const step = base.step(title, async () => await fn(), located(phase, title, site));
    return step as Promise<Awaited<T>>;
  },
};

function located(phase: Phase, title: string, site: CallSite | null): { location?: CallSite } {
  if (!site) return {};
  mirrored[stepKey(title, site)] = phase;
  return { location: site };
}

/** Records the test while `use` runs it, and attaches the recording to its result. */
export async function recordTest(testInfo: RecordedTest, use: () => Promise<void>): Promise<void> {
  const given = annotationOf(testInfo.annotations, testInfo);
  // A describe's scenario(…) has a row of its own, which the test does not take.
  const row = given?.row ? rowOf(given.key) : undefined;
  mirrored = {};
  // A worker runs file after file, and would keep the sources of them all. It keeps every row: it
  // loads each file once, and a test of a file it returns to finds its row only here.
  if (testInfo.file !== lastFile) forgetFiles();
  lastFile = testInfo.file;
  startTest({
    testId: testInfo.testId,
    name: testInfo.titlePath.slice(1).join(SEPARATOR),
    scenario: given !== null,
    // A copy, so that a body which changes its row is still compared with the cells as declared.
    row: row ? { ...row } : null,
  });
  // Nothing public tells a fixture when the hooks end and the body begins. The reporter finds the
  // steps of hooks in Playwright's step tree, and refuses those that do not belong there.
  enterBody();
  await use();
  const recorded = finishTest(testInfo.testId, testInfo.errors.length > 0);
  if (!given) return;
  const recording: Recording = { file: testInfo.file, recorded, mirrored };
  // Not testInfo.attach(), which adds a step of its own to the tree.
  testInfo.attachments.push({
    name: RESERVED,
    contentType: 'application/json',
    body: Buffer.from(JSON.stringify(recording)),
  });
}

/** Playwright's `test`, which records the steps of its scenarios. */
export const test: TestType<
  PlaywrightTestArgs & PlaywrightTestOptions,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions
> = base.extend<{ _given: undefined }, { _givenWorker: undefined }>({
  // Automatic worker fixtures are set up before any hook, so a helper a beforeAll calls returns a
  // promise as in a test.
  _givenWorker: [
    // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from its first parameter
    async ({}, use) => {
      // What the reporter handed the workers through the environment: the locale, and whether
      // the steps keep their call sites for the narration lint.
      const locale = process.env.GIVEN_LOCALE;
      const sites = process.env.GIVEN_STEP_SITES === '1';
      configure({ mirror: stepMirror, sites, ...(locale ? { locale } : {}) });
      await use(undefined);
    },
    { scope: 'worker', auto: true, box: true },
  ],
  _given: [
    // eslint-disable-next-line no-empty-pattern -- as above
    async ({}, use, testInfo) => {
      await recordTest(testInfo, () => use(undefined));
    },
    // A timeout of its own, since Playwright skips a teardown once a hook or another fixture has used
    // up the time they share, and the steps would be lost with it.
    { auto: true, box: true, timeout: 30_000 },
  ],
});
