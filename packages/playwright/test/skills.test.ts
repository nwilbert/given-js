import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { checkSkills } from '../../core/src/command/skills.ts';

const skills = fileURLToPath(new URL('../skills/', import.meta.url));

test('ships the skills of @given-js/vitest, byte for byte: pnpm skills:copy copies them', () => {
  const vitest = fileURLToPath(new URL('../../vitest/skills/', import.meta.url));
  expect(checkSkills(vitest, skills)).toEqual([]);
});

test("the API reference names what @given-js/playwright exports: Vitest's, with test for cases", async () => {
  const exported = Object.keys(await import('../src/index.ts'));
  const api = readFileSync(join(skills, 'given-js-authoring', 'references', 'api.md'), 'utf8');
  const table = api.split('## Exports')[1]?.split('\n## ')[0] ?? '';
  const named = table
    .split('\n')
    .filter((line) => line.startsWith('| `'))
    .flatMap((line) => [...(line.split('|')[1] ?? '').matchAll(/`([A-Za-z]\w*)/g)])
    .map((match) => match[1] ?? '');
  const playwright = api.split('## Under Playwright')[1]?.split('\n## ')[0] ?? '';
  expect(playwright).toContain("- `test` is Playwright's own");
  expect(playwright).toContain("- `cases` is Vitest's alone");
  expect(exported.sort()).toEqual([...named.filter((name) => name !== 'cases'), 'test'].sort());
});
