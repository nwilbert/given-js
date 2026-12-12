import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { checkSkills } from '../../core/src/command/skills.ts';
import { apiExports, apiSection } from '../../../test/api-reference.ts';

const skills = fileURLToPath(new URL('../skills/', import.meta.url));

test('ships the skills of @given-js/vitest, byte for byte: pnpm skills:copy copies them', () => {
  const vitest = fileURLToPath(new URL('../../vitest/skills/', import.meta.url));
  expect(checkSkills(vitest, skills)).toEqual([]);
});

test("the API reference names what @given-js/playwright exports: Vitest's, with test for cases", async () => {
  const exported = Object.keys(await import('../src/index.ts'));
  const named = apiExports(skills);
  const playwright = apiSection(skills, 'Under Playwright');
  expect(playwright).toContain("- `test` is Playwright's own");
  expect(playwright).toContain("- `cases` is Vitest's alone");
  expect(exported.sort()).toEqual([...named.filter((name) => name !== 'cases'), 'test'].sort());
});
