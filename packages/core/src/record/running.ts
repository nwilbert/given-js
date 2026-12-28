// What runs in this worker, which says where a step records: the current test, and the blocks around
// it. The adapters tell it as their runner starts and ends each.
import type { CapturedCase } from '../capture.ts';
import { shared } from '../shared.ts';
import { Recorder, type TestIdentity } from './recorder.ts';

export function startTest(identity: TestIdentity): void {
  const s = slot();
  const leads = s.blocks.flatMap((block) => block.recorder?.finish() ?? []);
  s.recorder = new Recorder(identity, 'test', leads);
}

/**
 * A block (a file or a `describe`) starts: its beforeAll hooks run next. Those of a `concurrent` one run
 * at once with a sibling's, and nothing tells their steps apart, so they record nothing.
 */
export function startBlock(id: string, name: string, concurrent: boolean): void {
  const identity = { testId: id, name, scenario: true, row: null };
  slot().blocks.push({ id, recorder: concurrent ? null : new Recorder(identity, 'block') });
}

/** A test is next, its aroundEach hooks first: the beforeAll hooks of the blocks around it are over. */
export function endBlockSetup(): void {
  for (const block of slot().blocks) block.recorder?.enter('teardown');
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
    if (!running.scenario) {
      warnOnce(
        `no-scenario:${running.testId}`,
        `test "${running.name}" is without scenario(…), so its steps record nothing.`,
      );
      return null;
    }
    return running;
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

/** Ends the test, unless one without scenario that overlapped it has taken the slot. */
export function finishTest(testId: string): CapturedCase | null {
  const s = slot();
  const recorder = s.recorder;
  if (recorder?.testId !== testId) return null;
  s.recorder = null;
  return recorder.finish();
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
  /** Null for a concurrent block. */
  recorder: Recorder | null;
}

const CONCURRENT =
  "steps in the beforeAll hook of a concurrent block record nothing; its hooks run at once with a sibling's.";

interface Slot {
  recorder: Recorder | null;
  /** The running blocks, outermost first. */
  blocks: Block[];
  warned: Set<string>;
}

function slot(): Slot {
  return shared('given-js.current', () => ({
    recorder: null,
    blocks: [],
    warned: new Set(),
  }));
}
