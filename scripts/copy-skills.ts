// `pnpm skills:copy`: both adapters ship the same agent skills, so that a project that installs both
// gets one set whichever links them. They are written in packages/vitest/skills/; this mirrors them
// into packages/playwright/skills/, and a test of the Playwright adapter fails until it has run.
import console from 'node:console';
import { fileURLToPath } from 'node:url';
import { installSkills } from '../packages/core/src/command/skills.ts';

export const SKILLS = fileURLToPath(new URL('../packages/vitest/skills/', import.meta.url));
export const COPY = fileURLToPath(new URL('../packages/playwright/skills/', import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const removed = installSkills(SKILLS, COPY).filter((line) => !line.startsWith('wrote '));
  console.log(
    [...removed, 'Copied packages/vitest/skills/ into packages/playwright/skills/.'].join('\n'),
  );
}
