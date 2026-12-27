import { type CapturedCase, type CapturedStep, narrationText } from '../src/capture.ts';
import { currentRecorder, enterBody, finishTest, startTest } from '../src/record/running.ts';

/** Each step as `phase text`. */
export function outline(steps: CapturedStep[]): string[] {
  return steps.map((s) => `${s.phase} ${narrationText(s.narration)}`);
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
export function finishCurrent(): CapturedCase | null {
  const recorder = currentRecorder();
  return recorder ? finishTest(recorder.testId) : null;
}
