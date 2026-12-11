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
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { CommandAdapter, GlossaryConfig } from '../src/command/glossary.ts';
import { givenCommand } from '../src/command/main.ts';
import type { GlossaryOption } from '../src/glossary/option.ts';

const glossaryFixture = fileURLToPath(
  new URL('fixtures/glossary/table/GLOSSARY.md', import.meta.url),
);
const skillsFixture = fileURLToPath(new URL('fixtures/command/skills/', import.meta.url));
const fakePytestGiven = fileURLToPath(new URL('fixtures/render/fake-report.mjs', import.meta.url));

interface Exit {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Runs `given` in `cwd` as the Vitest adapter's bin does, as pytest-given's CLI tests do with
 * monkeypatch.chdir and capsys. `vitest` reads the configs as the adapter would.
 */
async function given(cwd: string, args: string[], vitest = reader('Vitest', null)): Promise<Exit> {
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
    exit.code = await givenCommand(args, {
      adapter: '@given-js/vitest',
      command: vitest,
      skills: skillsFixture,
    });
    return exit;
  } finally {
    process.chdir(previous);
    for (const spy of spies) spy.mockRestore();
  }
}

/** A reader that hands back `glossary`, and records each call's arguments. */
function reader(
  runner: string,
  glossary: GlossaryOption | null | undefined,
  calls: unknown[][] = [],
) {
  return {
    readGlossaryConfig(file: string | undefined, configLoader: string | undefined) {
      calls.push([file, configLoader]);
      if (glossary === null) throw new Error(`the ${runner} config has no Given.js.`);
      return Promise.resolve({ glossary, root: process.cwd() } satisfies GlossaryConfig);
    },
  } satisfies CommandAdapter;
}

/**
 * A project in the temp directory with the glossary fixture and a config file for each runner in
 * `files`. A Playwright config comes with an installed @given-js/playwright whose `command` entry
 * reads `playwright`; `installed: false` leaves it out.
 */
function project(files: string[], playwright: GlossaryOption | null = null, installed = true) {
  const root = mkdtempSync(join(tmpdir(), 'given-command-'));
  copyFileSync(glossaryFixture, join(root, 'GLOSSARY.md'));
  for (const file of files) writeFileSync(join(root, file), 'export default {};\n');
  if (installed) {
    const adapter = join(root, 'node_modules', '@given-js', 'playwright');
    mkdirSync(adapter, { recursive: true });
    writeFileSync(
      join(adapter, 'package.json'),
      JSON.stringify({ name: '@given-js/playwright', exports: { './command': './command.mjs' } }),
    );
    writeFileSync(
      join(adapter, 'command.mjs'),
      `export async function readGlossaryConfig() {\n` +
        `  return { glossary: ${JSON.stringify(playwright)}, root: process.cwd() };\n}\n`,
    );
  }
  return root;
}

function moduleOf(root: string, path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

const generating = (generate: string): GlossaryOption => ({
  file: 'GLOSSARY.md',
  format: 'table',
  generate,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('npx given glossary', () => {
  test('writes the module a Vitest config generates, importing from the Vitest adapter', async () => {
    const root = project(['vitest.config.ts']);
    const result = await given(root, ['glossary'], reader('Vitest', generating('tests/pg.ts')));
    expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote tests/pg.ts.\n', stderr: '' });
    expect(moduleOf(root, 'tests/pg.ts')).toContain("import { term } from '@given-js/vitest';");
  });

  test(
    'reads a Playwright config through the Playwright adapter the project installs',
    scenario(),
    async () => {
      Given`a project with both adapters, run through the ${Gj['Given command'].l} of the Vitest one`;
      Given`only a Playwright config, whose ${Gj.Reporter.l} generates ${Gj['Term handle'].l.s}`;
      const root = project(['playwright.config.ts'], generating('pg.ts'));
      When`the ${Gj['Given command'].l} runs as given glossary`;
      const result = await given(root, ['glossary']);
      Then`it writes the module the ${Gj.Reporter.l} would, importing from the Playwright adapter`;
      expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote pg.ts.\n', stderr: '' });
      expect(moduleOf(root, 'pg.ts')).toContain("import { term } from '@given-js/playwright';");
    },
  );

  test('a vite.config counts as a Vitest config', async () => {
    const root = project(['vite.config.mjs']);
    expect((await given(root, ['glossary'], reader('Vitest', generating('pg.ts')))).code).toBe(0);
  });

  test('writes the modules of both runners, each from its own config', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], generating('e2e/pg.ts'));
    const result = await given(root, ['glossary'], reader('Vitest', generating('unit/pg.ts')));
    expect(result.stdout).toBe('Given.js: wrote unit/pg.ts.\nGiven.js: wrote e2e/pg.ts.\n');
    expect(moduleOf(root, 'e2e/pg.ts')).toContain("from '@given-js/playwright'");
  });

  test('refuses two configs that generate one module, since each imports from its own adapter', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], generating('pg.ts'));
    expect(await given(root, ['glossary'], reader('Vitest', generating('pg.ts')))).toEqual({
      code: 2,
      stdout: '',
      stderr:
        'Given.js: the Vitest and the Playwright config both generate pg.ts; give each its own ' +
        'module, since each imports its term handles from its own adapter.\n',
    });
    expect(existsSync(join(root, 'pg.ts'))).toBe(false);
  });

  test('passes over the config of a runner whose adapter the project does not install', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], null, false);
    const result = await given(root, ['glossary'], reader('Vitest', generating('pg.ts')));
    expect(result.stdout).toBe('Given.js: wrote pg.ts.\n');
  });

  test('fails without a config of an installed adapter', async () => {
    expect(await given(project(['playwright.config.ts'], null, false), ['glossary'])).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: found no Vitest or Playwright config here; name one with --config.\n',
    });
  });

  test('--check reports an unchanged module up to date, and fails on a stale one', async () => {
    const root = project(['vitest.config.ts']);
    const vitest = reader('Vitest', generating('pg.ts'));
    await given(root, ['glossary'], vitest);
    expect((await given(root, ['glossary', '--check'], vitest)).stdout).toBe(
      'Given.js: pg.ts is up to date.\n',
    );
    writeFileSync(join(root, 'pg.ts'), `${moduleOf(root, 'pg.ts')}// edited\n`);
    expect(await given(root, ['glossary', '--check'], vitest)).toEqual({
      code: 1,
      stdout: '',
      stderr: 'Given.js: pg.ts is stale; run npx given glossary.\n',
    });
    expect(moduleOf(root, 'pg.ts')).toMatch(/\/\/ edited\n$/);
  });

  test('--config and --configLoader reach the reader', async () => {
    const calls: unknown[][] = [];
    const root = project([]);
    const vitest = reader('Vitest', generating('pg.ts'), calls);
    const args = ['glossary', '--config', 'vitest.e2e.config.ts', '--configLoader', 'native'];
    expect((await given(root, args, vitest)).code).toBe(0);
    expect(calls).toEqual([[join(root, 'vitest.e2e.config.ts'), 'native']]);
  });

  test.for<[string, string | null]>([
    ['playwright.config.ts', "from '@given-js/playwright'"],
    ['vitest.config.ts', "from '@given-js/vitest'"],
    ['e2e.config.ts', null],
  ])('--config %s names its runner by its name', async ([file, imports]) => {
    const root = project([], generating('pg.ts'));
    const result = await given(
      root,
      ['glossary', '--config', file],
      reader('Vitest', generating('pg.ts')),
    );
    if (imports) expect(moduleOf(root, 'pg.ts')).toContain(imports);
    else {
      expect(result.stderr).toBe(
        'Given.js: cannot tell whether e2e.config.ts configures Vitest or Playwright: its name ' +
          'starts with neither vitest, vite nor playwright, and the project installs both adapters.\n',
      );
    }
  });

  test('--config with another name is the only installed adapter’s', async () => {
    const root = project([], null, false);
    const result = await given(
      root,
      ['glossary', '--config', 'e2e.config.ts'],
      reader('Vitest', generating('pg.ts')),
    );
    expect(result.stdout).toBe('Given.js: wrote pg.ts.\n');
  });

  test('fails for a Playwright config the project has no adapter for', async () => {
    const root = project([], null, false);
    expect((await given(root, ['glossary', '--config', 'playwright.config.ts'])).stderr).toBe(
      'Given.js: playwright.config.ts needs @given-js/playwright, which the project does not install.\n',
    );
  });

  test('fails for a code glossary, which generates nothing', async () => {
    const run = await given(
      project(['vitest.config.ts']),
      ['glossary'],
      reader('Vitest', { module: 'language.ts' }),
    );
    expect(run.stderr).toBe(
      'Given.js: a glossary declared in code has nothing to generate; its handles are its exports.\n',
    );
  });

  test('fails without a glossary', async () => {
    const run = await given(
      project(['vitest.config.ts']),
      ['glossary'],
      reader('Vitest', undefined),
    );
    expect(run.stderr).toBe('Given.js: the glossary option names no module to generate.\n');
  });

  test("fails with the reader's message, and no stack trace", async () => {
    const run = await given(project(['vitest.config.ts']), ['glossary']);
    expect(run).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: the Vitest config has no Given.js.\n',
    });
  });

  test.for([
    ['an unknown command', ['gloss']],
    ['an unknown option', ['glossary', '--verbose']],
    ['an unknown config loader', ['glossary', '--configLoader', 'webpack']],
    ['an option of skills install', ['glossary', '--dest', 'skills']],
  ])('prints usage for %s', async ([, args]) => {
    expect(await given(project([]), args as string[])).toEqual({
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
  test('writes every bundled skill', async () => {
    const run = await given(mkdtempSync(join(tmpdir(), 'given-command-')), [
      'skills',
      'install',
      '--dest',
      'agent-skills',
    ]);
    expect(run).toEqual({
      code: 0,
      stdout: 'wrote agent-skills/given-js-example/SKILL.md\n',
      stderr: '',
    });
  });

  test('installs into .claude/skills by default', async () => {
    const root = mkdtempSync(join(tmpdir(), 'given-command-'));
    expect((await given(root, ['skills', 'install'])).code).toBe(0);
    expect(existsSync(join(root, '.claude', 'skills', 'given-js-example', 'SKILL.md'))).toBe(true);
  });

  test('--check exits 1 on drift and 0 in sync', async () => {
    const root = mkdtempSync(join(tmpdir(), 'given-command-'));
    const check = ['skills', 'install', '--dest', 'agent-skills', '--check'];
    const drift = await given(root, check);
    expect(drift.code).toBe(1);
    expect(drift.stdout).toBe('missing: agent-skills/given-js-example/SKILL.md\n');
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
    expect(await given(mkdtempSync(join(tmpdir(), 'given-command-')), args as string[])).toEqual({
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
    const root = mkdtempSync(join(tmpdir(), 'given-command-'));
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
