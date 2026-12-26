// What runs in this worker, which says where a step records: the current test, and the blocks around
// it. The adapters tell it as their runner starts and ends each.
import type { CapturedCase } from '../capture.ts';
import { GivenError } from '../errors.ts';
import { shared } from '../shared.ts';
import { Recorder, type TestIdentity } from './recorder.ts';

export function startTest(identity: TestIdentity): void {
  const s = slot();
  const running = s.recorder;
  // Two tests without scenario record nothing, so neither can take the other's steps. A test that
  // went on unrecorded still runs, and a scenario starting beside it would take its steps.
  if (running && (identity.scenario || running.scenario)) {
    // The running test goes on unrecorded, so its steps neither record nor fall to its block.
    s.recorder = dropped(running);
    throw new GivenError(
      `test "${identity.name}" started while "${running.name}" was still running in this worker. ${ONE_AT_A_TIME}`,
    );
  }
  // A sibling block's beforeAll hooks still run (describe.concurrent): nothing tells their steps
  // from the test's.
  const open = s.blocks.filter((block) => block.open);
  for (const block of open) concurrent(block);
  if (open.length > 0 && identity.scenario) {
    s.recorder = dropped(identity);
    throw new GivenError(
      `test "${identity.name}" started while a block's beforeAll hooks were still running in this worker. ${ONE_AT_A_TIME}`,
    );
  }
  const leads = s.blocks.flatMap((block) => block.recorder?.finish(false) ?? []);
  s.recorder = new Recorder(identity, 'test', leads);
}

/**
 * A test's run begins: its aroundEach hooks run before its attempt starts and after it ends, and
 * until the run settles, a step outside the attempt records nothing.
 */
export function pendTest(): void {
  slot().pending = true;
}

/** The test's run is over, its aroundEach hooks included. */
export function settleTest(): void {
  slot().pending = false;
}

/** A block (a file or a `describe`) starts: its beforeAll hooks run next. */
export function startBlock(id: string, parentId: string | null, name: string): void {
  const s = slot();
  const innermost = s.blocks.at(-1);
  const nested = (innermost?.id ?? null) === parentId;
  // A sibling still runs (describe.concurrent): the two blocks' hooks run at once, and nothing
  // tells one's steps from the other's. So does a test running while the block starts.
  if (innermost && !nested) concurrent(innermost);
  const running = s.recorder;
  const recorder =
    nested && !running
      ? new Recorder({ testId: id, name, scenario: true, row: null }, 'block')
      : null;
  s.blocks.push({ id, recorder, open: true });
  if (running?.scenario) {
    s.recorder = dropped(running);
    throw new GivenError(
      `block "${name}" started while test "${running.name}" was still running in this worker. ${ONE_AT_A_TIME}`,
    );
  }
}

/** The beforeAll hooks of the block that started last have ended or failed: afterAll follows. */
export function endBlockSetup(): void {
  const block = slot().blocks.findLast((b) => b.open);
  if (!block) return;
  block.open = false;
  block.recorder?.enter('teardown');
}

/** A block ends, after its afterAll hooks. */
export function finishBlock(id: string): void {
  const blocks = slot().blocks;
  const index = blocks.findIndex((block) => block.id === id);
  if (index >= 0) blocks.splice(index, 1);
}

/**
 * Where a step records: the current scenario, else the beforeAll hooks of the innermost block.
 * Null, with a warning where it helps, when the step records nothing.
 */
export function stepTarget(): Recorder | null {
  const s = slot();
  const running = s.recorder;
  if (running) {
    if (running.kind === 'dropped') return null;
    if (!running.scenario) {
      warnOnce(
        `no-scenario:${running.testId}`,
        `test "${running.name}" is without scenario(…), so its steps record nothing.`,
      );
      return null;
    }
    return running;
  }
  if (s.pending) {
    warnOnce(
      'around',
      'a step in an aroundEach hook records nothing. Narrate setup in beforeEach, and checks in the test body.',
    );
    return null;
  }
  const block = s.blocks.at(-1);
  if (!block) {
    warnOnce(
      'outside',
      'a step outside any test records nothing (a module top level, a beforeAll or afterAll hook under Playwright, or a promise that outlived its test).',
    );
    return null;
  }
  if (!block.recorder) warnOnce('concurrent', CONCURRENT);
  return block.recorder;
}

/** The current test's body begins: every phase may record from here on. */
export function enterBody(): void {
  slot().recorder?.enter('body');
}

/** The current test's body has ended: afterEach hooks, cleanups and fixture teardown follow. */
export function enterTeardown(): void {
  slot().recorder?.enter('teardown');
}

/**
 * Ends the test, if it still holds the slot: a test without scenario that a later one overlapped
 * has left it to that one. `errored`: an error escaped the test after its body started.
 */
export function finishTest(testId: string, errored: boolean): CapturedCase | null {
  const s = slot();
  const recorder = s.recorder;
  if (recorder?.testId !== testId) return null;
  s.recorder = null;
  return recorder.finish(errored);
}

export function currentRecorder(): Recorder | null {
  return slot().recorder;
}

export function warnOnce(key: string, message: string): void {
  const s = slot();
  if (s.warned.has(key)) return;
  s.warned.add(key);
  process.emitWarning(message, 'GivenJsWarning');
}

interface Block {
  id: string;
  /** Null once the block is found to run concurrently with a sibling or a test. */
  recorder: Recorder | null;
  /** Its beforeAll hooks still run. */
  open: boolean;
}

const ONE_AT_A_TIME =
  'Given.js records one test at a time per worker, so scenarios cannot run as test.concurrent or in describe.concurrent.';

const CONCURRENT =
  "steps in the beforeAll hook of a concurrent block record nothing; its hooks run at once with a sibling's.";

function dropped({ testId, name }: { testId: string; name: string }): Recorder {
  return new Recorder({ testId, name, scenario: false, row: null }, 'dropped');
}

function concurrent(block: Block): void {
  if (block.open && block.recorder?.recordedAny()) warnOnce('concurrent', CONCURRENT);
  block.recorder = null;
}

interface Slot {
  recorder: Recorder | null;
  /** The running blocks, outermost first. */
  blocks: Block[];
  /** A test runs outside its attempt: between pendTest and settleTest. */
  pending: boolean;
  warned: Set<string>;
}

function slot(): Slot {
  return shared('given-js.current', () => ({
    recorder: null,
    blocks: [],
    pending: false,
    warned: new Set(),
  }));
}
