// The dependency direction AGENTS.md documents, held to the imports.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'oxc-parser';
import { describe, expect, test } from 'vitest';

const PACKAGES = fileURLToPath(new URL('../../', import.meta.url));
const CORE = join(PACKAGES, 'core', 'src');

// Each folder of Core's sources, and the folders it may import; '' is Core's root.
const ALLOWED: Record<string, readonly string[]> = {
  '': [],
  markdown: [''],
  source: [''],
  glossary: ['', 'markdown', 'source'],
  grouping: ['', 'markdown', 'glossary'],
  lint: ['', 'markdown', 'glossary'],
  report: ['', 'markdown', 'glossary', 'grouping', 'lint', 'source'],
  record: ['', 'markdown', 'glossary', 'source'],
  command: ['', 'glossary', 'report'],
};
// The package's entry points re-export from every folder.
const ENTRIES = ['index.ts', 'adapter.ts'].map((entry) => join(CORE, entry));
const RUNNERS = [
  'vitest',
  '@vitest',
  'jest',
  '@jest',
  'playwright',
  '@playwright',
  'mocha',
  'node:test',
];

interface Import {
  file: string;
  line: number;
  /** As written: `./x.ts`, `node:fs`, `oxc-parser`. */
  request: string;
}

describe('Core', () => {
  test('the direction names every folder of its sources', () => {
    const folders = readdirSync(CORE, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(folders.sort()).toEqual(Object.keys(ALLOWED).filter(Boolean).sort());
  });

  test('a folder imports only what the direction allows', () => {
    const violations = importsIn(CORE).flatMap((found) => {
      const from = folderOf(found.file);
      if (ENTRIES.includes(found.file) || !found.request.startsWith('.')) return [];
      const to = folderOf(resolve(dirname(found.file), found.request));
      return to === from || ALLOWED[from]?.includes(to) ? [] : [shown(found, CORE)];
    });
    expect(violations).toEqual([]);
  });

  test('imports no test runner', () => {
    const violations = importsIn(CORE)
      .filter((found) => RUNNERS.includes(nameOrScope(found.request)))
      .map((found) => shown(found, CORE));
    expect(violations).toEqual([]);
  });
});

describe.each(['vitest', 'playwright'])('the %s adapter', (name) => {
  const adapter = join(PACKAGES, name, 'src');

  test('reaches Core only through its entry points', () => {
    const violations = importsIn(adapter)
      .filter((found) =>
        found.request.startsWith('.')
          ? relative(adapter, resolve(dirname(found.file), found.request)).startsWith('..')
          : found.request.startsWith('@given-js/core/') &&
            found.request !== '@given-js/core/adapter',
      )
      .map((found) => shown(found, adapter));
    expect(violations).toEqual([]);
  });

  test("exports all of Core's authoring API, its types too", () => {
    const exported = exportsOf(join(adapter, 'index.ts'));
    const missing = exportsOf(join(CORE, 'index.ts')).filter((each) => !exported.includes(each));
    // A Playwright loop names its row through scenario({ row }).
    expect(missing).toEqual(name === 'playwright' ? ['cases'] : []);
  });
});

describe('reading imports', () => {
  test('sees type imports, re-exports, side-effect imports and dynamic imports', () => {
    const text = [
      "import type { A } from './a.ts';",
      "import { b, type C } from '../b.ts';",
      "export { d } from './d.ts';",
      "export type * from './e.ts';",
      "import './f.ts';",
      "const g = await import('./g.ts');",
    ].join('\n');
    expect(importsOf('x.ts', text).map(({ line, request }) => [line, request])).toEqual([
      [1, './a.ts'],
      [2, '../b.ts'],
      [5, './f.ts'],
      [3, './d.ts'],
      [4, './e.ts'],
      [6, './g.ts'],
    ]);
  });
});

function importsIn(root: string): Import[] {
  return sourceFiles(root).flatMap((file) => importsOf(file, readFileSync(file, 'utf8')));
}

/** The names a module exports, types included. */
function exportsOf(file: string): string[] {
  const { module } = parseSync(file, readFileSync(file, 'utf8'));
  return module.staticExports.flatMap((found) =>
    found.entries.flatMap(({ exportName }) => (exportName.name === null ? [] : [exportName.name])),
  );
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

function importsOf(file: string, text: string): Import[] {
  const { module } = parseSync(file, text);
  const at = (start: number, request: string): Import => ({
    file,
    line: text.slice(0, start).split('\n').length,
    request,
  });
  return [
    ...module.staticImports.map((found) => at(found.start, found.moduleRequest.value)),
    ...module.staticExports.flatMap((found) =>
      found.entries.flatMap((entry) =>
        entry.moduleRequest ? [at(entry.start, entry.moduleRequest.value)] : [],
      ),
    ),
    ...module.dynamicImports.flatMap((found) => {
      const literal = /^['"](.*)['"]$/.exec(
        text.slice(found.moduleRequest.start, found.moduleRequest.end),
      );
      return literal?.[1] === undefined ? [] : [at(found.start, literal[1])];
    }),
  ];
}

/** The folder of Core's sources a file sits in, '' for the root. */
function folderOf(file: string): string {
  const parts = relative(CORE, file).split(sep);
  return parts.length > 1 ? (parts[0] ?? '') : '';
}

/** The package's name or scope: `vitest` for `vitest/node`, `@vitest` for `@vitest/expect`. */
function nameOrScope(request: string): string {
  return request.split('/')[0] ?? '';
}

function shown(found: Import, root: string): string {
  return `${relative(root, found.file).split(sep).join('/')}:${String(found.line)} imports ${found.request}`;
}
