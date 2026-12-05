import { type CapturedCase, type CapturedStep, narrationText } from '../src/capture.ts';
import { currentRecorder, finishTest } from '../src/record/recorder.ts';

/** Each step as `phase text`, children indented. */
export function outline(steps: CapturedStep[], depth = 0): string[] {
  return steps.flatMap((s) => [
    `${'  '.repeat(depth)}${s.phase} ${narrationText(s.narration)}`,
    ...outline(s.children, depth + 1),
  ]);
}

/** Finishes whichever test holds the slot, if any. */
export function finishCurrent(errored = false): CapturedCase | null {
  const recorder = currentRecorder();
  return recorder ? finishTest(recorder.testId, errored) : null;
}
