import { EventEmitter } from 'node:events';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { given } from '../src/plugin.ts';

const glossaryFixture = fileURLToPath(
  new URL('../../core/test/fixtures/glossary/table/GLOSSARY.md', import.meta.url),
);

interface FakeServer {
  config: { root: string; logger: { error: (message: string) => void } };
  watcher: EventEmitter & { add: (path: string) => void; watched: string[] };
  errors: string[];
}

function fakeServer(root: string): FakeServer {
  const errors: string[] = [];
  const watched: string[] = [];
  const watcher = Object.assign(new EventEmitter(), {
    watched,
    add: (path: string) => {
      watched.push(path);
    },
  });
  return { config: { root, logger: { error: (m) => errors.push(m) } }, watcher, errors };
}

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'given-plugin-'));
  copyFileSync(glossaryFixture, join(root, 'GLOSSARY.md'));
  return root;
}

function start(plugin: ReturnType<typeof given>, server: FakeServer): void {
  (plugin.configureServer as unknown as (server: FakeServer) => void)(server);
}

const glossary = {
  file: 'GLOSSARY.md',
  format: 'table',
  avoidColumn: 'Avoid',
  generate: 'pg.generated.ts',
} as const;

describe('the plugin', () => {
  test('writes the glossary module when the server starts', () => {
    const root = project();
    const server = fakeServer(root);
    start(given({ glossary }), server);
    const module = readFileSync(join(root, 'pg.generated.ts'), 'utf8');
    expect(module).toContain("import { term } from '@given-js/vitest';\n");
    expect(module).toContain("  Guest: term('Guest'),\n");
    expect(server.watcher.watched).toEqual([join(root, 'GLOSSARY.md')]);
  });

  test('rewrites the module when the glossary changes', () => {
    const root = project();
    const server = fakeServer(root);
    start(given({ glossary }), server);
    const file = join(root, 'GLOSSARY.md');
    writeFileSync(file, `${readFileSync(file, 'utf8')}| Suite | A larger room. | |\n`);
    server.watcher.emit('change', file);
    expect(readFileSync(join(root, 'pg.generated.ts'), 'utf8')).toContain(
      "  Suite: term('Suite'),\n",
    );
    expect(server.errors).toEqual([]);
  });

  test('ignores changes to other files', () => {
    const root = project();
    const server = fakeServer(root);
    start(given({ glossary }), server);
    const module = join(root, 'pg.generated.ts');
    writeFileSync(module, 'edited\n');
    server.watcher.emit('change', join(root, 'other.md'));
    expect(readFileSync(module, 'utf8')).toBe('edited\n');
  });

  test('logs an unreadable glossary in watch and keeps the module', () => {
    const root = project();
    const server = fakeServer(root);
    start(given({ glossary }), server);
    const module = readFileSync(join(root, 'pg.generated.ts'), 'utf8');
    const file = join(root, 'GLOSSARY.md');
    writeFileSync(file, `${readFileSync(file, 'utf8')}| € | No ASCII letter. | |\n`);
    server.watcher.emit('change', file);
    expect(readFileSync(join(root, 'pg.generated.ts'), 'utf8')).toBe(module);
    expect(server.errors).toEqual([expect.stringContaining("derived id is empty for '€'")]);
  });

  test('logs one error once, however many events one edit fires', () => {
    const root = project();
    const server = fakeServer(root);
    start(given({ glossary }), server);
    const file = join(root, 'GLOSSARY.md');
    const valid = readFileSync(file, 'utf8');
    writeFileSync(file, `${valid}| € | No ASCII letter. | |\n`);
    server.watcher.emit('change', file);
    server.watcher.emit('change', file);
    expect(server.errors).toHaveLength(1);
    writeFileSync(file, valid);
    server.watcher.emit('change', file);
    writeFileSync(file, `${valid}| € | No ASCII letter. | |\n`);
    server.watcher.emit('change', file);
    expect(server.errors).toHaveLength(2);
  });

  test('fails at start on an unreadable glossary', () => {
    const root = project();
    expect(() => {
      start(given({ glossary: { ...glossary, file: 'MISSING.md' } }), fakeServer(root));
    }).toThrow('Given.js: glossary file not found:');
  });

  test('writes nothing without generate', () => {
    const root = project();
    const server = fakeServer(root);
    start(given({ glossary: { file: 'GLOSSARY.md', format: 'table' } }), server);
    expect(existsSync(join(root, 'pg.generated.ts'))).toBe(false);
    expect(server.watcher.watched).toEqual([]);
  });

  test('exposes its options on api', () => {
    const options = { output: 'reports', glossary };
    expect(given(options).api).toEqual({ options });
  });
});
