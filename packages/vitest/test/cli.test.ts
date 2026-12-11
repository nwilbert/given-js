import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import { main } from '../src/cli.ts';
import { given as plugin } from '../src/plugin.ts';
import type { GivenOptions } from '../src/reporter.ts';

const glossaryFixture = fileURLToPath(
  new URL('../../core/test/fixtures/glossary/table/GLOSSARY.md', import.meta.url),
);

interface Exit {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs `given` in `cwd`, as pytest-given's CLI tests do with monkeypatch.chdir and capsys. */
async function given(cwd: string, args: string[]): Promise<Exit> {
  const exit = { code: -1, stdout: '', stderr: '' };
  const capture = (stream: 'stdout' | 'stderr') =>
    vi.spyOn(process[stream], 'write').mockImplementation((chunk: string | Uint8Array) => {
      exit[stream] += String(chunk);
      return true;
    });
  const spies = [capture('stdout'), capture('stderr')];
  const previous = process.cwd();
  process.chdir(cwd);
  try {
    exit.code = await main(args);
    return exit;
  } finally {
    process.chdir(previous);
    for (const spy of spies) spy.mockRestore();
  }
}

/**
 * A Vitest config whose plugin is the given() plugin as the command reads it, its name and its api
 * (plugin.test.ts holds given() to them): Node loads the config with no Given.js source to resolve.
 */
function config(options: GivenOptions | null, extra = ''): string {
  const { name, api } = plugin(options ?? {}) as { name: string; api: unknown };
  const plugins = options ? JSON.stringify([{ name, api }]) : '[]';
  return `export default { ${extra}plugins: ${plugins} };\n`;
}

/** A project in the temp directory whose config's plugin options are `options`. */
function project(options: GivenOptions | null): string {
  const root = mkdtempSync(join(tmpdir(), 'given-cli-'));
  copyFileSync(glossaryFixture, join(root, 'GLOSSARY.md'));
  writeFileSync(join(root, 'vitest.config.mjs'), config(options));
  return root;
}

const fakePytestGiven = fileURLToPath(
  new URL('../../core/test/fixtures/render/fake-report.mjs', import.meta.url),
);

afterEach(() => {
  vi.unstubAllEnvs();
});

const withModule: GivenOptions = {
  glossary: { file: 'GLOSSARY.md', format: 'table', generate: 'tests/pg.generated.ts' },
};
const glossaryArgs = ['glossary', '--configLoader', 'native'];

describe('npx given glossary', () => {
  test('writes the module', scenario(), async () => {
    Given`a Vitest config whose ${Gj.Plugin.l} generates ${Gj['Term handle'].l.s} from a ${Gj['Markdown glossary']}`;
    const root = project(withModule);
    When`the ${Gj['Given command'].l} runs as given glossary`;
    const result = await given(root, glossaryArgs);
    Then`it writes the module, with a ${Gj['Term handle'].l} for each ${Gj.Term.l}`;
    expect(result).toEqual({
      code: 0,
      stdout: 'Given.js: wrote tests/pg.generated.ts.\n',
      stderr: '',
    });
    expect(readFileSync(join(root, 'tests', 'pg.generated.ts'), 'utf8')).toContain(
      "  Guest: term('Guest'),\n",
    );
  });

  test('reports an unchanged module up to date', async () => {
    const root = project(withModule);
    await given(root, glossaryArgs);
    expect((await given(root, [...glossaryArgs, '--check'])).stdout).toBe(
      'Given.js: tests/pg.generated.ts is up to date.\n',
    );
  });

  test('--check fails on a stale module and leaves it', async () => {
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

  test('--config names another config file', async () => {
    const root = project(null);
    writeFileSync(join(root, 'other.config.mjs'), config(withModule));
    expect((await given(root, [...glossaryArgs, '--config', 'other.config.mjs'])).stdout).toBe(
      'Given.js: wrote tests/pg.generated.ts.\n',
    );
  });

  test('resolves the glossary against the root the config sets', async () => {
    const root = project(null);
    const sub = join(root, 'sub');
    mkdirSync(sub);
    copyFileSync(glossaryFixture, join(sub, 'GLOSSARY.md'));
    writeFileSync(
      join(sub, 'vitest.config.mjs'),
      config(withModule, 'root: import.meta.dirname, '),
    );
    expect(
      await given(root, [...glossaryArgs, '--config', join('sub', 'vitest.config.mjs')]),
    ).toEqual({ code: 0, stdout: 'Given.js: wrote sub/tests/pg.generated.ts.\n', stderr: '' });
  });

  test('fails without the plugin', async () => {
    expect(await given(project(null), glossaryArgs)).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: the Vitest config has no given() plugin.\n',
    });
  });

  test('fails without generate', async () => {
    const root = project({ glossary: { file: 'GLOSSARY.md', format: 'table' } });
    expect((await given(root, glossaryArgs)).stderr).toBe(
      'Given.js: given({ glossary }) names no module to generate.\n',
    );
  });

  test('fails for a code glossary, which generates nothing', async () => {
    expect(
      (await given(project({ glossary: { module: 'language.ts' } }), glossaryArgs)).stderr,
    ).toBe(
      'Given.js: a glossary declared in code has nothing to generate; its handles are its exports.\n',
    );
  });

  test('fails without a glossary', async () => {
    expect((await given(project({}), glossaryArgs)).stderr).toBe(
      'Given.js: given({ glossary }) names no module to generate.\n',
    );
  });

  test('fails on an unreadable glossary', async () => {
    const root = project({
      glossary: { file: 'MISSING.md', format: 'table', generate: 'pg.ts' },
    });
    const run = await given(root, glossaryArgs);
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(/^Given\.js: glossary file not found: .*MISSING\.md\.\n$/);
  });

  test('fails on a missing config file without a stack trace', async () => {
    const run = await given(project(withModule), [...glossaryArgs, '--config', 'nope.config.mjs']);
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(/^Given\.js: .*nope\.config\.mjs.*\n$/);
    expect(run.stderr).not.toMatch(/^\s+at /m);
  });

  test.for([
    ['an unknown command', ['gloss']],
    ['an unknown option', ['glossary', '--verbose']],
    ['an unknown config loader', ['glossary', '--configLoader', 'webpack']],
    ['an option of skills install', ['glossary', '--dest', 'skills']],
  ])('prints usage for %s', async ([, args]) => {
    expect(await given(project(null), args as string[])).toEqual({
      code: 2,
      stdout: '',
      stderr: USAGE,
    });
  });
});

const USAGE =
  'Usage: given glossary [--config <file>] [--configLoader <bundle|runner|native>] [--check]\n' +
  '       given skills install [--dest <dir>] [--check]\n' +
  '       given <report|citations|delta> [<argument>...]\n';

describe('npx given skills install', () => {
  const skills = readdirSync(fileURLToPath(new URL('../skills/', import.meta.url)));

  test('writes every bundled skill', async () => {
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

  test('installs into .claude/skills by default', async () => {
    const root = mkdtempSync(join(tmpdir(), 'given-cli-'));
    expect((await given(root, ['skills', 'install'])).code).toBe(0);
    expect(existsSync(join(root, '.claude', 'skills', 'given-js-authoring', 'SKILL.md'))).toBe(
      true,
    );
  });

  test('--check exits 1 on drift and 0 in sync', async () => {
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

  test.for([
    ['without a subcommand', ['skills']],
    ['with an option of glossary', ['skills', 'install', '--config', 'vitest.config.ts']],
  ])('prints usage %s', async ([, args]) => {
    expect(await given(mkdtempSync(join(tmpdir(), 'given-cli-')), args as string[])).toEqual({
      code: 2,
      stdout: '',
      stderr: USAGE,
    });
  });
});

describe('npx given report, citations and delta', () => {
  test('given report has pytest-given render the report', scenario(), async () => {
    Given`a ${Gj.Report.l} that Given.js wrote`;
    vi.stubEnv('PYTEST_GIVEN_COMMAND', `"${process.execPath}" "${fakePytestGiven}"`);
    const root = mkdtempSync(join(tmpdir(), 'given-cli-'));
    When`the ${Gj['Given command'].l} runs as given report, with options of pytest-given's`;
    const args = ['report', 'report.json', '--theme', 'dark', '-o', 'report.html'];
    const result = await given(root, args);
    Then`pytest-given's report command gets every argument as written`;
    expect(result).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(readFileSync(join(root, 'report.html'), 'utf8')).toBe(args.join(' '));
  });

  test.for(['report', 'citations', 'delta'])('%s exits as pytest-given does', async (command) => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', `"${process.execPath}" -e "process.exit(3)"`);
    expect((await given(tmpdir(), [command, 'report.json'])).code).toBe(3);
  });

  test('fails when pytest-given cannot start', async () => {
    vi.stubEnv('PYTEST_GIVEN_COMMAND', 'given-js-no-such-command');
    const run = await given(tmpdir(), ['report', 'report.json']);
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(/^Given\.js: could not run pytest-given \(/);
  });
});
