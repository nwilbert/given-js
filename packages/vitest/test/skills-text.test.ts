import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../skills/', import.meta.url));
const skills = readdirSync(root);

/** Every Markdown file of the bundled skills, absolute. */
function markdown(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? markdown(join(dir, entry.name))
      : entry.name.endsWith('.md')
        ? [join(dir, entry.name)]
        : [],
  );
}

describe('the bundled skills', () => {
  test('are one per task: writing, reading, citing, comparing and reviewing', () => {
    expect(skills.sort()).toEqual([
      'given-js-authoring',
      'given-js-citing',
      'given-js-delta',
      'given-js-navigating',
      'given-js-reviewing',
    ]);
  });

  test.for(skills)('%s has front matter naming it, described by when to use it', (skill) => {
    const text = readFileSync(join(root, skill, 'SKILL.md'), 'utf8');
    const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(text);
    expect(front?.[1]).toBe(skill);
    expect(front?.[2]).toMatch(/^Use when /);
  });

  test("send no reader to pytest-given's own skills, which speak of pytest", () => {
    const named = markdown(root).filter((file) =>
      /pytest-given(-(authoring|citing|delta|navigating|reviewing)| skills)\b/.test(
        readFileSync(file, 'utf8'),
      ),
    );
    expect(named).toEqual([]);
  });

  test('name only skills that are bundled', () => {
    const named = markdown(root).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\bgiven-js-[a-z]+\b/g)].map(([name]) => name),
    );
    expect([...new Set(named)].filter((name) => !skills.includes(name))).toEqual([]);
  });

  test('link only to files that exist', () => {
    const broken = markdown(root).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\]\(([^)#\s]+\.md)(#[^)]*)?\)/g)]
        .map((match) => match[1] ?? '')
        .filter((link) => !/^[a-z]+:/.test(link))
        .filter((link) => !existsSync(resolve(dirname(file), link)))
        .map((link) => `${file}: ${link}`),
    );
    expect(broken).toEqual([]);
  });

  test('the API reference names only what @given-js/vitest exports', async () => {
    const exported = Object.keys(await import('../src/index.ts'));
    const api = readFileSync(join(root, 'given-js-authoring', 'references', 'api.md'), 'utf8');
    const table = api.split('## Exports')[1]?.split('\n## ')[0] ?? '';
    const named = table
      .split('\n')
      .filter((line) => line.startsWith('| `'))
      .flatMap((line) => [...(line.split('|')[1] ?? '').matchAll(/`([A-Za-z]\w*)/g)])
      .map((match) => match[1] ?? '');
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !exported.includes(name))).toEqual([]);
    expect(exported.filter((name) => !named.includes(name))).toEqual([]);
  });
});
