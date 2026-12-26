import { type CapturedCase, type CapturedStep, narrationText } from '../src/capture.ts';
import { currentRecorder, enterBody, finishTest, startTest } from '../src/record/running.ts';

/** Each step as `phase text`, children indented. */
export function outline(steps: CapturedStep[], depth = 0): string[] {
  return steps.flatMap((s) => [
    `${'  '.repeat(depth)}${s.phase} ${narrationText(s.narration)}`,
    ...outline(s.children, depth + 1),
  ]);
}

/** What a test with this body records. */
export function record(body: () => void, row: Record<string, unknown> | null = null): CapturedCase {
  startTest({ testId: 'test', name: 'test', scenario: true, row });
  enterBody();
  body();
  const recorded = finishCurrent();
  if (!recorded) throw new Error('nothing recorded');
  return recorded;
}

/** Finishes whichever test holds the slot, if any. */
export function finishCurrent(errored = false): CapturedCase | null {
  const recorder = currentRecorder();
  return recorder ? finishTest(recorder.testId, errored) : null;
}
