// What a report's steps and titles were built from, which the report leaves out and the narration
// lint reads back: report building notes it, and lint/ may not import report/.
import type { CapturedStep } from './capture.ts';
import type { Narration, Phrases, Step } from './schema.ts';

/** Notes that the report's `step` was built from `captured`, which keeps what the report leaves out. */
export function builtFrom(step: Step, captured: CapturedStep): Step {
  origins.set(step, captured);
  return step;
}

export function capturedOf(step: Step): CapturedStep | undefined {
  return origins.get(step);
}

/** Notes both phrases of each phrase token a shown title read, which `narration` shows one of. */
export function shownWith(narration: Narration, phrases: Phrases[]): Narration {
  shownPhrases.set(narration, phrases);
  return narration;
}

export function shownPhrasesOf(narration: Narration): Phrases[] {
  return shownPhrases.get(narration) ?? [];
}

const origins = new WeakMap<Step, CapturedStep>();
const shownPhrases = new WeakMap<Narration, Phrases[]>();
