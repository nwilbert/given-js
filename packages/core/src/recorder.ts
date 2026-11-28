import { AsyncLocalStorage } from 'node:async_hooks';
import {
  type CapturedAttachment,
  type CapturedCase,
  type CapturedNarration,
  type CapturedStep,
  partText,
} from './capture.ts';
import type { Phase } from './schema.ts';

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

interface OpenStep {
  step: CapturedStep;
  pendingThen: CapturedNarration | null;
}

interface Frame {
  list: CapturedStep[];
  open: OpenStep | null;
  owner: CapturedStep | null;
}

export class Recorder {
  readonly testId: string;
  readonly scenario: boolean;
  readonly row: Record<string, unknown> | null;
  private readonly root: Frame = { list: [], open: null, owner: null };
  // A helper's frame follows the async call tree, so concurrent helper calls stay siblings.
  private readonly frames = new AsyncLocalStorage<Frame>();
  private readonly warnings: string[] = [];
  private readonly unreadSites: string[] = [];

  constructor(identity: TestIdentity) {
    this.testId = identity.testId;
    this.scenario = identity.scenario;
    this.row = identity.row;
  }

  openLine(phase: Phase, narration: CapturedNarration): void {
    const frame = this.frame();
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
      result = this.frames.run(inner, fn);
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
    const frame = this.frame();
    const target = frame.open?.step ?? frame.owner;
    if (!target)
      throw new Error('attach() needs an open step: call it after a Given, When or Then line.');
    target.attachments.push(attachment);
  }

  warn(message: string): void {
    this.warnings.push(message);
  }

  unread(reason: string): void {
    if (!this.unreadSites.includes(reason)) this.unreadSites.push(reason);
  }

  finish(errored: boolean): CapturedCase | null {
    close(this.root, errored);
    if (!this.scenario) return null;
    return { steps: this.root.list, warnings: this.warnings, unread: this.unreadSites };
  }

  private frame(): Frame {
    return this.frames.getStore() ?? this.root;
  }

  private checkPhase(frame: Frame, phase: Phase): void {
    if (frame.owner && frame.owner.phase !== phase) {
      throw new Error(
        `Given.js: a ${phase} step inside a ${frame.owner.phase} helper ("${plainText(frame.owner)}"). ` +
          'A helper narrates steps of its own phase only.',
      );
    }
  }
}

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

function plainText(step: CapturedStep): string {
  return step.narration.parts.map(partText).join('');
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

// On the global object: the runner and each test file import separate copies of Core.
const SLOT = Symbol.for('given-js.current');

function slot(): Slot {
  const holder = globalThis as unknown as Record<symbol, Slot | undefined>;
  holder[SLOT] ??= { recorder: null, warned: new Set() };
  return holder[SLOT];
}
