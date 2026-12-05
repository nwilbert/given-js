import { execFile } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, test } from 'vitest';

const bin = fileURLToPath(new URL('../src/bin.ts', import.meta.url));
const plugin = pathToFileURL(fileURLToPath(new URL('../src/plugin.ts', import.meta.url))).href;
const glossaryFixture = fileURLToPath(
  new URL('../../core/test/fixtures/glossary/table/GLOSSARY.md', import.meta.url),
);
// Node strips types itself from 22.18 on; earlier 22.x need the flag.
const stripTypes = (process.features as { typescript?: unknown }).typescript
  ? []
  : ['--experimental-strip-types'];

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs `given` from source in `cwd`, with Node's own config loader so the plugin is the source's. */
async function given(cwd: string, args: string[]): Promise<Run> {
  try {
    const { stdout, stderr } = await promisify(execFile)(
      process.execPath,
      [...stripTypes, '--conditions=@given-js/source', bin, ...args],
      { cwd },
    );
    return { code: 0, stdout, stderr };
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string };
    return { code, stdout, stderr };
  }
}

/** A project in the temp directory whose config's plugin options are `options`. */
function project(options: string): string {
  const root = mkdtempSync(join(tmpdir(), 'given-cli-'));
  copyFileSync(glossaryFixture, join(root, 'GLOSSARY.md'));
  writeFileSync(
    join(root, 'vitest.config.mjs'),
    `import { given } from '${plugin}';\nexport default { plugins: [${options}] };\n`,
  );
  return root;
}

const withModule = `given({ glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/pg.generated.ts' } })`;
const glossaryArgs = ['glossary', '--configLoader', 'native'];

describe('npx given glossary', () => {
  test('writes the module', { timeout: 30_000 }, async () => {
    const root = project(withModule);
    expect(await given(root, glossaryArgs)).toEqual({
      code: 0,
      stdout: 'Given.js: wrote tests/pg.generated.ts.\n',
      stderr: '',
    });
    expect(readFileSync(join(root, 'tests', 'pg.generated.ts'), 'utf8')).toContain(
      "  Guest: term('Guest'),\n",
    );
  });

  test('reports an unchanged module up to date', { timeout: 30_000 }, async () => {
    const root = project(withModule);
    await given(root, glossaryArgs);
    expect((await given(root, [...glossaryArgs, '--check'])).stdout).toBe(
      'Given.js: tests/pg.generated.ts is up to date.\n',
    );
  });

  test('--check fails on a stale module and leaves it', { timeout: 30_000 }, async () => {
    const root = project(withModule);
    await given(root, glossaryArgs);
    const module = join(root, 'tests', 'pg.generated.ts');
    writeFileSync(module, `${readFileSync(module, 'utf8')}// edited\n`);
    const edited = readFileSync(module, 'utf8');
    expect(await given(root, [...glossaryArgs, '--check'])).toEqual({
      code: 1,
      stdout: '',
      stderr: 'Given.js: tests/pg.generated.ts is stale; run npx given glossary.\n',
    });
    expect(readFileSync(module, 'utf8')).toBe(edited);
  });

  test('--config names another config file', { timeout: 30_000 }, async () => {
    const root = project('');
    writeFileSync(
      join(root, 'other.config.mjs'),
      `import { given } from '${plugin}';\nexport default { plugins: [${withModule}] };\n`,
    );
    expect((await given(root, [...glossaryArgs, '--config', 'other.config.mjs'])).stdout).toBe(
      'Given.js: wrote tests/pg.generated.ts.\n',
    );
  });

  test('resolves the glossary against the root the config sets', { timeout: 30_000 }, async () => {
    const root = project('');
    const sub = join(root, 'sub');
    mkdirSync(sub);
    copyFileSync(glossaryFixture, join(sub, 'GLOSSARY.md'));
    writeFileSync(
      join(sub, 'vitest.config.mjs'),
      `import { given } from '${plugin}';\n` +
        `export default { root: import.meta.dirname, plugins: [${withModule}] };\n`,
    );
    expect(
      await given(root, [...glossaryArgs, '--config', join('sub', 'vitest.config.mjs')]),
    ).toEqual({ code: 0, stdout: 'Given.js: wrote sub/tests/pg.generated.ts.\n', stderr: '' });
  });

  test('fails without the plugin', { timeout: 30_000 }, async () => {
    expect(await given(project(''), glossaryArgs)).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: the Vitest config has no given() plugin.\n',
    });
  });

  test('fails without generate', { timeout: 30_000 }, async () => {
    const root = project(`given({ glossary: { file: 'GLOSSARY.md', format: 'table' } })`);
    expect((await given(root, glossaryArgs)).stderr).toBe(
      'Given.js: given({ glossary }) names no module to generate.\n',
    );
  });

  test('fails for a code glossary, which generates nothing', { timeout: 30_000 }, async () => {
    expect(
      (await given(project(`given({ glossary: { module: 'language.ts' } })`), glossaryArgs)).stderr,
    ).toBe(
      'Given.js: a glossary declared in code has nothing to generate; its handles are its exports.\n',
    );
  });

  test('fails without a glossary', { timeout: 30_000 }, async () => {
    expect((await given(project('given({})'), glossaryArgs)).stderr).toBe(
      'Given.js: given({ glossary }) names no module to generate.\n',
    );
  });

  test('fails on an unreadable glossary', { timeout: 30_000 }, async () => {
    const root = project(
      `given({ glossary: { file: 'MISSING.md', format: 'table', generate: 'pg.ts' } })`,
    );
    const run = await given(root, glossaryArgs);
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(/^Given\.js: glossary file not found: .*MISSING\.md\.\n$/);
  });

  test('fails on a missing config file without a stack trace', { timeout: 30_000 }, async () => {
    const run = await given(project(withModule), [...glossaryArgs, '--config', 'nope.config.mjs']);
    expect(run.code).toBe(2);
    // Vite logs its own line first.
    expect(run.stderr).toMatch(/\nGiven\.js: .*nope\.config\.mjs.*\n$/);
    expect(run.stderr).not.toMatch(/^\s+at /m);
  });

  test('prints usage for an unknown command', { timeout: 30_000 }, async () => {
    expect(await given(project(''), ['gloss'])).toEqual({
      code: 2,
      stdout: '',
      stderr: USAGE,
    });
  });
});

const USAGE =
  'Usage: given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]\n' +
  '       given skills install [--dest <dir>] [--check]\n';

describe('npx given skills install', () => {
  const skills = ['given-js-authoring', 'given-js-reviewing'];

  test('writes both bundled skills', { timeout: 30_000 }, async () => {
    const run = await given(mkdtempSync(join(tmpdir(), 'given-cli-')), [
      'skills',
      'install',
      '--dest',
      'agent-skills',
    ]);
    expect(run.code).toBe(0);
    for (const skill of skills) {
      expect(run.stdout).toContain(`wrote agent-skills/${skill}/SKILL.md\n`);
    }
  });

  test('installs into .claude/skills by default', { timeout: 30_000 }, async () => {
    const root = mkdtempSync(join(tmpdir(), 'given-cli-'));
    expect((await given(root, ['skills', 'install'])).code).toBe(0);
    expect(existsSync(join(root, '.claude', 'skills', 'given-js-authoring', 'SKILL.md'))).toBe(
      true,
    );
  });

  test('--check exits 1 on drift and 0 in sync', { timeout: 30_000 }, async () => {
    const root = mkdtempSync(join(tmpdir(), 'given-cli-'));
    const check = ['skills', 'install', '--dest', 'agent-skills', '--check'];
    const drift = await given(root, check);
    expect(drift.code).toBe(1);
    expect(drift.stdout).toContain('missing: agent-skills/given-js-authoring/SKILL.md\n');
    await given(root, ['skills', 'install', '--dest', 'agent-skills']);
    expect(await given(root, check)).toEqual({
      code: 0,
      stdout: 'skills in sync: agent-skills\n',
      stderr: '',
    });
  });

  test('prints usage without a subcommand', { timeout: 30_000 }, async () => {
    expect(await given(mkdtempSync(join(tmpdir(), 'given-cli-')), ['skills'])).toEqual({
      code: 2,
      stdout: '',
      stderr: USAGE,
    });
  });
});
