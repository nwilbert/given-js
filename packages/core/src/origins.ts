// What a report's steps were built from, which the report leaves out and the narration
// lint reads back: report building notes it, and lint/ may not import report/.
import type { CapturedStep } from './capture.ts';
import type { Step } from './schema.ts';

/** Notes that the report's `step` was built from `captured`, which keeps what the report leaves out. */
export function builtFrom(step: Step, captured: CapturedStep): Step {
  origins.set(step, captured);
  return step;
}

export function capturedOf(step: Step): CapturedStep | undefined {
  return origins.get(step);
}

const origins = new WeakMap<Step, CapturedStep>();
