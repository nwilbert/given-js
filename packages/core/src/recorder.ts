import { AsyncLocalStorage } from 'node:async_hooks';
import {
  type CapturedAttachment,
  type CapturedCase,
  type CapturedNarration,
  type CapturedStep,
  narrationText,
} from './capture.ts';
import type { Phase } from './schema.ts';
import { shared } from './shared.ts';

export interface TestIdentity {
  testId: string;
  scenario: boolean;
  row: Record<string, unknown> | null;
}

export function startTest(identity: TestIdentity): void {
  const s = slot();
  // Two tests without scenario record nothing, so neither can take the other's steps.
  if (s.recorder && (s.recorder.scenario || identity.scenario)) {
    const other = s.recorder.testId;
    s.recorder = null;
    throw new Error(
      `Given.js: test ${identity.testId} started while ${other} was still running in this worker. ` +
        'Given.js records one test at a time per worker, so scenarios cannot run as test.concurrent or in describe.concurrent.',
    );
  }
  s.recorder = new Recorder(identity);
}

/** The current test's body begins: every phase may record from here on. */
export function enterBody(): void {
  slot().recorder?.enter('body');
}

/** The current test's body has ended: afterEach hooks, cleanups and fixture teardown follow. */
export function enterTeardown(): void {
  slot().recorder?.enter('teardown');
}

/** Ends the current test. `errored`: an error escaped the test after its body started. */
export function finishTest(errored: boolean): CapturedCase | null {
  const s = slot();
  const recorder = s.recorder;
  s.recorder = null;
  return recorder?.finish(errored) ?? null;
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

/** Before the body only given steps record; after it nothing does. */
type Stage = 'setup' | 'body' | 'teardown';

interface OpenStep {
  step: CapturedStep;
  pendingThen: CapturedNarration | null;
}

interface Frame {
  list: CapturedStep[];
  open: OpenStep | null;
  owner: CapturedStep | null;
}

// A helper's frame follows the async call tree, so concurrent helper calls stay siblings. One for
// all recorders: every live AsyncLocalStorage slows each later async operation in the process.
const helperFrames = new AsyncLocalStorage<{ recorder: Recorder; frame: Frame }>();

export class Recorder {
  readonly testId: string;
  readonly scenario: boolean;
  readonly row: Record<string, unknown> | null;
  private readonly root: Frame = { list: [], open: null, owner: null };
  private readonly unreadSites: string[] = [];
  private stage: Stage = 'setup';

  constructor(identity: TestIdentity) {
    this.testId = identity.testId;
    this.scenario = identity.scenario;
    this.row = identity.row;
  }

  enter(stage: Stage): void {
    this.stage = stage;
  }

  openLine(phase: Phase, narration: CapturedNarration): void {
    const frame = this.frame();
    this.checkStage(phase, narration);
    this.checkPhase(frame, phase);
    close(frame, false);
    const step = newStep(phase, narration);
    frame.list.push(step);
    frame.open = { step, pendingThen: null };
  }

  /** The `.Then` of a `When` line: a `then` follows the `when` once it closes without an error. */
  chainThen(narration: CapturedNarration): void {
    const open = this.frame().open;
    if (open?.step.phase === 'when') open.pendingThen = narration;
  }

  runHelper<R>(phase: Phase, narration: CapturedNarration, fn: () => R): R {
    const frame = this.frame();
    this.checkStage(phase, narration);
    this.checkPhase(frame, phase);
    const step = newStep(phase, narration);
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
    if (this.stage === 'teardown') {
      throw new Error(`Given.js: attach() after the test body, ${TEARDOWN}. Attach in the body.`);
    }
    const frame = this.frame();
    const target = frame.open?.step ?? frame.owner;
    if (!target)
      throw new Error('attach() needs an open step: call it after a Given, When or Then line.');
    target.attachments.push(attachment);
  }

  unread(reason: string): void {
    if (!this.unreadSites.includes(reason)) this.unreadSites.push(reason);
  }

  finish(errored: boolean): CapturedCase | null {
    close(this.root, errored);
    if (!this.scenario) return null;
    return { steps: this.root.list, unread: this.unreadSites };
  }

  private frame(): Frame {
    const store = helperFrames.getStore();
    return store?.recorder === this ? store.frame : this.root;
  }

  private checkStage(phase: Phase, narration: CapturedNarration): void {
    const text = narrationText(narration);
    if (this.stage === 'teardown') {
      throw new Error(
        `Given.js: a step after the test body ("${text}"), ${TEARDOWN}. Narrate it in the body.`,
      );
    }
    if (this.stage === 'setup' && phase !== 'given') {
      throw new Error(
        `Given.js: a ${phase} step before the test body ("${text}"), in a beforeEach hook. Setup narrates given steps only: Given\`…\`.`,
      );
    }
  }

  private checkPhase(frame: Frame, phase: Phase): void {
    if (frame.owner && frame.owner.phase !== phase) {
      throw new Error(
        `Given.js: a ${phase} step inside a ${frame.owner.phase} helper ("${narrationText(frame.owner.narration)}"). ` +
          'A helper narrates steps of its own phase only.',
      );
    }
  }
}

const TEARDOWN = "in an afterEach hook, a cleanup or a fixture's teardown";

/** Closes the frame's open step; a pending `.Then` is recorded unless an error escaped. */
function close(frame: Frame, errored: boolean): void {
  const open = frame.open;
  frame.open = null;
  if (!open?.pendingThen || errored) return;
  const index = frame.list.indexOf(open.step);
  frame.list.splice(index + 1, 0, newStep('then', open.pendingThen));
}

function newStep(phase: Phase, narration: CapturedNarration): CapturedStep {
  return { phase, narration, children: [], attachments: [] };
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
  warned: Set<string>;
}

function slot(): Slot {
  return shared('given-js.current', () => ({ recorder: null, warned: new Set() }));
}
