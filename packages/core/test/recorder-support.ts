import { type CapturedStep, narrationText } from '../src/capture.ts';

/** Each step as `phase text`, children indented. */
export function outline(steps: CapturedStep[], depth = 0): string[] {
  return steps.flatMap((s) => [
    `${'  '.repeat(depth)}${s.phase} ${narrationText(s.narration)}`,
    ...outline(s.children, depth + 1),
  ]);
}
