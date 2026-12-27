// What a report's steps were built from, which the report leaves out and the narration
// lint reads back: report building notes it, and lint/ may not import report/.
import type { CapturedStep } from './capture.ts';
import type { Narration, Step } from './schema.ts';

/** The report's step for `captured`, noted as built from it. */
export function builtFrom(
  captured: CapturedStep,
  narration: Narration,
  attachments: Step['attachments'],
): Step {
  const { phase } = captured;
  const step: Step = {
    phase,
    narration,
    children: [],
    attachments,
    pins: null,
    fixture_name: null,
  };
  origins.set(step, captured);
  return step;
}

export function capturedOf(step: Step): CapturedStep | undefined {
  return origins.get(step);
}

const origins = new WeakMap<Step, CapturedStep>();
