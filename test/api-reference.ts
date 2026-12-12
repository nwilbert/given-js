// The agent skills' API reference, for the tests that hold each adapter's exports to it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The section under `## <heading>` of the API reference in the skills directory `skills`. */
export function apiSection(skills: string, heading: string): string {
  const api = readFileSync(join(skills, 'given-js-authoring', 'references', 'api.md'), 'utf8');
  return api.split(`## ${heading}`)[1]?.split('\n## ')[0] ?? '';
}

/** The names the first column of the reference's Exports table lists. */
export function apiExports(skills: string): string[] {
  return apiSection(skills, 'Exports')
    .split('\n')
    .filter((line) => line.startsWith('| `'))
    .flatMap((line) => [...(line.split('|')[1] ?? '').matchAll(/`([A-Za-z]\w*)/g)])
    .map((match) => match[1] ?? '');
}
