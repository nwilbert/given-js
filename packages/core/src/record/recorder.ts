import { AsyncLocalStorage } from 'node:async_hooks';
import {
  type CallSite,
  type CapturedAttachment,
  type CapturedCase,
  type CapturedNarration,
  type CapturedStep,
  narrationText,
} from '../capture.ts';
import type { Phase } from '../schema.ts';
import { GivenError } from '../errors.ts';
import { shared } from '../shared.ts';

export interface TestIdentity {
  testId: string;
  /** How messages name the test: its describe titles and its own title. */
  name: string;
  scenario: boolean;
  row: Record<string, unknown> | null;
}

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

export class Recorder {
  readonly testId: string;
  readonly name: string;
  readonly scenario: boolean;
  readonly row: Record<string, unknown> | null;
  private readonly root: Frame = { list: [], open: null, owner: null };
  private readonly unreadSites: string[] = [];
  private stage: Stage = 'setup';
  readonly kind: Kind;
  private readonly leads: CapturedCase[];

  constructor(identity: TestIdentity, kind: Kind, leads: CapturedCase[] = []) {
    this.testId = identity.testId;
    this.name = identity.name;
    this.scenario = identity.scenario;
    this.row = identity.row;
    this.kind = kind;
    this.leads = leads;
  }

  recordedAny(): boolean {
    return this.root.list.length > 0;
  }

  enter(stage: Stage): void {
    this.stage = stage;
  }

  openLine(phase: Phase, narration: CapturedNarration, site: CallSite | null = null): void {
    const frame = this.frameFor(phase, narration);
    close(frame, false);
    const step = newStep(phase, narration, site);
    frame.list.push(step);
    frame.open = { step, pendingThen: null };
  }

  /** The `.Then` of a `When` line: a `then` follows the `when` once it closes without an error. */
  chainThen(narration: CapturedNarration, site: CallSite | null = null): void {
    const open = this.frame().open;
    if (open?.step.phase === 'when') open.pendingThen = { narration, site };
  }

  runHelper<R>(
    phase: Phase,
    narration: CapturedNarration,
    fn: () => R,
    site: CallSite | null = null,
  ): R {
    const frame = this.frameFor(phase, narration);
    const step = newStep(phase, narration, site);
    if (frame.open?.step.phase === phase) frame.open.step.children.push(step);
    else {
      close(frame, false);
      frame.list.push(step);
    }
    const inner: Frame = { list: step.children, open: null, owner: step };
    let result: R;
    try {
      result = helperFrames.run({ recorder: this, frame: inner }, fn);
    } catch (error) {
      close(inner, true);
      throw error;
    }
    if (isPromiseLike(result)) {
      return result.then(
        (value) => {
          close(inner, false);
          return value;
        },
        (error: unknown) => {
          close(inner, true);
          throw error;
        },
      ) as R;
    }
    close(inner, false);
    return result;
  }

  attach(attachment: CapturedAttachment): void {
    if (this.stage === 'teardown') throw this.tooLate('attach()', 'Attach in the test body.');
    const frame = this.frame();
    const target = frame.open?.step ?? frame.owner;
    if (!target)
      throw new GivenError(
        'attach() needs an open step: call it after a Given, When or Then line.',
      );
    target.attachments.push(attachment);
  }

  unread(reason: string): void {
    if (!this.unreadSites.includes(reason)) this.unreadSites.push(reason);
  }

  finish(errored: boolean): CapturedCase | null {
    close(this.root, errored);
    if (!this.scenario) return null;
    const leads = [...this.leads, { steps: this.root.list, unread: this.unreadSites }];
    return {
      steps: leads.flatMap((lead) => lead.steps),
      unread: [...new Set(leads.flatMap((lead) => lead.unread))],
    };
  }

  private frame(): Frame {
    const store = helperFrames.getStore();
    return store?.recorder === this ? store.frame : this.root;
  }

  /** The frame a step of `phase` goes into, once the stage and an enclosing helper allow it. */
  private frameFor(phase: Phase, narration: CapturedNarration): Frame {
    const frame = this.frame();
    this.checkStage(phase, narration);
    this.checkPhase(frame, phase);
    return frame;
  }

  private checkStage(phase: Phase, narration: CapturedNarration): void {
    if (this.stage === 'teardown') {
      throw this.tooLate(
        `a step ("${narrationText(narration)}")`,
        'Narrate setup in a before hook and the rest in the test body.',
      );
    }
    if (this.stage === 'setup' && phase !== 'given') {
      const hook = this.kind === 'block' ? 'beforeAll' : 'beforeEach';
      throw new GivenError(
        `a ${phase} step before the test body ("${narrationText(narration)}"), in a ${hook} hook. Setup narrates given steps only: Given\`…\`.`,
      );
    }
  }

  private tooLate(subject: string, advice: string): GivenError {
    const when =
      this.kind === 'block'
        ? 'in an afterAll hook, or from a promise that outlived its test'
        : `after the test body, ${TEARDOWN}`;
    return new GivenError(`${subject} ${when}. ${advice}`);
  }

  private checkPhase(frame: Frame, phase: Phase): void {
    if (frame.owner && frame.owner.phase !== phase) {
      throw new GivenError(
        `a ${phase} step inside a ${frame.owner.phase} helper ("${narrationText(frame.owner.narration)}"). ` +
          'A helper narrates steps of its own phase only.',
      );
    }
  }
}

/** Before the body only given steps record; after it nothing does. */
type Stage = 'setup' | 'body' | 'teardown';

/**
 * A test records its own steps; a block records its beforeAll steps, which lead its tests; a test
 * that a concurrent one interrupted records nothing, and says nothing about it.
 */
type Kind = 'test' | 'block' | 'dropped';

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

interface OpenStep {
  step: CapturedStep;
  pendingThen: { narration: CapturedNarration; site: CallSite | null } | null;
}

interface Frame {
  list: CapturedStep[];
  open: OpenStep | null;
  owner: CapturedStep | null;
}

// A helper's frame follows the async call tree, so concurrent helper calls stay siblings. One for
// all recorders: every live AsyncLocalStorage slows each later async operation in the process.
const helperFrames = new AsyncLocalStorage<{ recorder: Recorder; frame: Frame }>();

const TEARDOWN =
  "in an afterEach hook, an onTestFinished callback, a cleanup or a fixture's teardown";

/** Closes the frame's open step; a pending `.Then` is recorded unless an error escaped. */
function close(frame: Frame, errored: boolean): void {
  const open = frame.open;
  frame.open = null;
  if (!open?.pendingThen || errored) return;
  const index = frame.list.indexOf(open.step);
  const { narration, site } = open.pendingThen;
  frame.list.splice(index + 1, 0, newStep('then', narration, site));
}

function newStep(
  phase: Phase,
  narration: CapturedNarration,
  site: CallSite | null = null,
): CapturedStep {
  const step: CapturedStep = { phase, narration, children: [], attachments: [] };
  if (site) step.site = site;
  return step;
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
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
