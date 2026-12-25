import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cases, Given, scenario, Then, When } from '@given-js/vitest';
import { Gj } from '../../../glossary.generated.ts';
import type { CommandAdapter, GlossaryConfig } from '../src/command/glossary.ts';
import type { GlossaryOption } from '../src/glossary/option.ts';
import { runGiven } from '../../../test/given-command.ts';
import type { Exit } from '../../../test/golden.ts';

const glossaryFixture = fileURLToPath(
  new URL('fixtures/glossary/table/GLOSSARY.md', import.meta.url),
);
const skillsFixture = fileURLToPath(new URL('fixtures/command/skills/', import.meta.url));
const fakePytestGiven = fileURLToPath(new URL('fixtures/render/fake-report.mjs', import.meta.url));

/** Runs `given` in `cwd` as the Vitest adapter's bin does, `vitest` reading its configs. */
function given(cwd: string, args: string[], vitest: CommandAdapter = reader(null)): Promise<Exit> {
  return runGiven(cwd, args, {
    adapter: '@given-js/vitest',
    command: vitest,
    skills: skillsFixture,
  });
}

/**
 * A Vitest adapter whose configs hand back `glossary`, recording each read's arguments. Without
 * `--config`, it finds a vitest.config.ts. With `glossary` null, the config fails to load.
 */
function reader(glossary: GlossaryOption | Unused | null | undefined, calls: unknown[][] = []) {
  return {
    runner: 'Vitest',
    options: { configLoader: ['bundle', 'runner', 'native'] },
    readGlossaryConfig(file: string | undefined, options: Readonly<Record<string, string>>) {
      calls.push([file, options]);
      if (!file && !existsSync('vitest.config.ts')) return Promise.resolve(null);
      if (glossary === null) throw new Error('the Vitest config fails to load.');
      if (glossary === WITHOUT_GIVEN) {
        return Promise.resolve({ withoutGiven: 'the Vitest config has no plugin.' });
      }
      return Promise.resolve({ glossary, root: process.cwd() } satisfies GlossaryConfig);
    },
  } satisfies CommandAdapter;
}

/**
 * A project in the temp directory with the glossary fixture and a config file for each runner in
 * `files`. A Playwright config comes with an installed @given-js/playwright whose `command` entry
 * reads `playwright`; `installed: false` leaves it out, and `'without command'` installs a release
 * that has no such entry.
 */
function project(
  files: string[],
  {
    playwright = null,
    installed = true,
  }: {
    playwright?: GlossaryOption | Unused | null | undefined;
    installed?: boolean | 'without command';
  } = {},
) {
  // macOS's temp directory is a symlink, which process.cwd() resolves.
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'given-command-')));
  copyFileSync(glossaryFixture, join(root, 'GLOSSARY.md'));
  for (const file of files) writeFileSync(join(root, file), 'export default {};\n');
  if (installed) {
    const adapter = join(root, 'node_modules', '@given-js', 'playwright');
    mkdirSync(adapter, { recursive: true });
    const exports = installed === true ? { './command': './command.mjs' } : { '.': './index.mjs' };
    writeFileSync(
      join(adapter, 'package.json'),
      JSON.stringify({ name: '@given-js/playwright', exports }),
    );
    writeFileSync(
      join(adapter, 'command.mjs'),
      "import { existsSync } from 'node:fs';\n" +
        "export const runner = 'Playwright';\n" +
        'export const options = {};\n' +
        'export async function readGlossaryConfig(file) {\n' +
        "  if (!file && !existsSync('playwright.config.ts')) return null;\n" +
        (playwright === WITHOUT_GIVEN
          ? "  return { withoutGiven: 'the Playwright config has no reporter.' };\n}\n"
          : `  return { glossary: ${JSON.stringify(playwright)}, root: process.cwd() };\n}\n`),
    );
  }
  return root;
}

/** What a reader hands back for a config that uses no Given.js. */
const WITHOUT_GIVEN = 'without Given.js';
type Unused = typeof WITHOUT_GIVEN;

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
    const result = await given(root, ['glossary'], reader(generating('tests/pg.ts')));
    expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote tests/pg.ts.\n', stderr: '' });
    expect(moduleOf(root, 'tests/pg.ts')).toContain("import { term } from '@given-js/vitest';");
  });

  test(
    '`given glossary` reads a Playwright config through the Playwright adapter the project installs',
    scenario(),
    async () => {
      Given`a project with both adapters, run through the ${Gj['Given command'].l} of the Vitest one`;
      Given`only a Playwright config, whose ${Gj.Reporter.l} generates ${Gj['Term handle'].l.s}`;
      const root = project(['playwright.config.ts'], { playwright: generating('pg.ts') });
      When`the ${Gj['Given command'].l} runs as \`given glossary\``;
      const result = await given(root, ['glossary']);
      Then`it writes the module the ${Gj.Reporter.l} would, importing from the Playwright adapter`;
      expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote pg.ts.\n', stderr: '' });
      expect(moduleOf(root, 'pg.ts')).toContain("import { term } from '@given-js/playwright';");
    },
  );

  test('writes the modules of both runners, each from its own config', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], {
      playwright: generating('e2e/pg.ts'),
    });
    const calls: unknown[][] = [];
    const args = ['glossary', '--configLoader', 'native'];
    const result = await given(root, args, reader(generating('unit/pg.ts'), calls));
    expect(result.stdout).toBe('Given.js: wrote unit/pg.ts.\nGiven.js: wrote e2e/pg.ts.\n');
    expect(moduleOf(root, 'e2e/pg.ts')).toContain("from '@given-js/playwright'");
    expect(calls).toEqual([[undefined, { configLoader: 'native' }]]);
  });

  test('refuses two configs that generate one module, since each imports from its own adapter', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], {
      playwright: generating('pg.ts'),
    });
    expect(await given(root, ['glossary'], reader(generating('pg.ts')))).toEqual({
      code: 2,
      stdout: '',
      stderr:
        'Given.js: the Vitest and the Playwright config both generate pg.ts; give each its own ' +
        'module, since each imports its term handles from its own adapter.\n',
    });
    expect(existsSync(join(root, 'pg.ts'))).toBe(false);
  });

  test.for<[string, GlossaryOption | undefined]>([
    ['no glossary', undefined],
    ['a glossary that generates nothing', { file: 'GLOSSARY.md', format: 'table' }],
    ['a glossary declared in code', { module: 'language.ts' }],
  ])('passes over a config it finds with %s, beside one that generates', async ([, option]) => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], { playwright: option });
    const result = await given(root, ['glossary'], reader(generating('unit/pg.ts')));
    expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote unit/pg.ts.\n', stderr: '' });
  });

  test(
    '`given glossary` passes over a config that uses no Given.js, beside one that does',
    scenario(),
    async () => {
      Given`a project with both adapters, and a Vitest config without the ${Gj.Plugin.l}`;
      Given`a Playwright config whose ${Gj.Reporter.l} generates ${Gj['Term handle'].l.s}`;
      const root = project(['vitest.config.ts', 'playwright.config.ts'], {
        playwright: generating('pg.ts'),
      });
      When`the ${Gj['Given command'].l} runs as \`given glossary\``;
      const result = await given(root, ['glossary'], reader(WITHOUT_GIVEN));
      Then`it writes the module the ${Gj.Reporter.l} would`;
      expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote pg.ts.\n', stderr: '' });
    },
  );

  test('passes over a Playwright config without Given.js beside a Vitest one with it', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], {
      playwright: WITHOUT_GIVEN,
    });
    const result = await given(root, ['glossary'], reader(generating('pg.ts')));
    expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote pg.ts.\n', stderr: '' });
  });

  test('fails for the configs it finds where none uses Given.js, and for one --config names', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], {
      playwright: WITHOUT_GIVEN,
    });
    const vitest = reader(WITHOUT_GIVEN);
    expect(await given(root, ['glossary'], vitest)).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: the Vitest config has no plugin.\n',
    });
    const named = await given(root, ['glossary', '--config', 'playwright.config.ts'], vitest);
    expect(named.stderr).toBe('Given.js: the Playwright config has no reporter.\n');
  });

  test('passes over the config of a runner whose adapter the project does not install', async () => {
    const root = project(['vitest.config.ts', 'playwright.config.ts'], { installed: false });
    const result = await given(root, ['glossary'], reader(generating('pg.ts')));
    expect(result.stdout).toBe('Given.js: wrote pg.ts.\n');
  });

  test('fails without a config of an installed adapter, naming their runners', async () => {
    expect(
      await given(project(['playwright.config.ts'], { installed: false }), ['glossary']),
    ).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: found no Vitest config here; name one with --config.\n',
    });
    expect((await given(project([]), ['glossary'])).stderr).toBe(
      'Given.js: found no Vitest or Playwright config here; name one with --config.\n',
    );
  });

  test(
    "`given glossary` refuses a runner's option where it reads no config of that runner",
    scenario(),
    async () => {
      Given`a project with both adapters, and only a Playwright config`;
      const root = project(['playwright.config.ts'], { playwright: generating('pg.ts') });
      When`the ${Gj['Given command'].l} runs as \`given glossary\` with Vitest's \`--configLoader\``;
      const result = await given(root, ['glossary', '--configLoader', 'native']);
      Then`it fails, naming the runner the option is for, and writes nothing`;
      expect(result).toEqual({
        code: 2,
        stdout: '',
        stderr:
          'Given.js: --configLoader is for a Vitest config, and given glossary reads none here.\n',
      });
      expect(existsSync(join(root, 'pg.ts'))).toBe(false);
    },
  );

  test('--check reports an unchanged module up to date, and fails on a stale one', async () => {
    const root = project(['vitest.config.ts']);
    const vitest = reader(generating('pg.ts'));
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
    const vitest = reader(generating('pg.ts'), calls);
    const args = ['glossary', '--config', 'vitest.e2e.config.ts', '--configLoader', 'native'];
    expect((await given(root, args, vitest)).code).toBe(0);
    expect(calls).toEqual([[join(root, 'vitest.e2e.config.ts'), { configLoader: 'native' }]]);
  });

  test.for<[string, string | null]>([
    ['playwright.config.ts', "from '@given-js/playwright'"],
    ['vitest.config.ts', "from '@given-js/vitest'"],
    ['e2e.config.ts', null],
  ])('--config %s names its runner by its name', async ([file, imports]) => {
    const root = project([], { playwright: generating('pg.ts') });
    const result = await given(root, ['glossary', '--config', file], reader(generating('pg.ts')));
    if (imports) expect(moduleOf(root, 'pg.ts')).toContain(imports);
    else {
      expect(result.stderr).toBe(
        'Given.js: cannot tell whether e2e.config.ts configures Vitest or Playwright: its name ' +
          'starts with neither vitest, vite nor playwright, and the project installs the adapter ' +
          'of each.\n',
      );
    }
  });

  test('--config with another name is the only installed adapter’s', async () => {
    const root = project([], { installed: false });
    const result = await given(
      root,
      ['glossary', '--config', 'e2e.config.ts'],
      reader(generating('pg.ts')),
    );
    expect(result.stdout).toBe('Given.js: wrote pg.ts.\n');
  });

  test('fails for a Playwright config the project has no adapter for', async () => {
    const root = project([], { installed: false });
    expect((await given(root, ['glossary', '--config', 'playwright.config.ts'])).stderr).toBe(
      'Given.js: playwright.config.ts needs @given-js/playwright, which the project does not install.\n',
    );
  });

  test('reads the config it is given beside another adapter whose command entry fails to load', async () => {
    const root = project([], { installed: 'without command' });
    const args = ['glossary', '--config', 'vitest.config.ts'];
    const result = await given(root, args, reader(generating('pg.ts')));
    expect(result).toEqual({ code: 0, stdout: 'Given.js: wrote pg.ts.\n', stderr: '' });
  });

  test('fails where it needs another adapter whose command entry fails to load', async () => {
    const root = project(['vitest.config.ts'], { installed: 'without command' });
    const found = await given(root, ['glossary'], reader(generating('pg.ts')));
    expect(found.code).toBe(2);
    expect(found.stderr).toMatch(
      /^Given\.js: @given-js\/playwright fails to load its command entry, which reads its runner's configs: .*\.\/command.*\. Install the same release of every Given\.js adapter\.\n$/,
    );
    expect(existsSync(join(root, 'pg.ts'))).toBe(false);
    const named = await given(root, ['glossary', '--config', 'playwright.config.ts']);
    expect(named.stderr).toBe(found.stderr);
  });

  test('fails for a code glossary, which generates nothing', async () => {
    const run = await given(
      project(['vitest.config.ts']),
      ['glossary'],
      reader({ module: 'language.ts' }),
    );
    expect(run.stderr).toBe(
      'Given.js: a glossary declared in code has nothing to generate; its handles are its exports.\n',
    );
  });

  test('fails without a glossary', async () => {
    const run = await given(project(['vitest.config.ts']), ['glossary'], reader(undefined));
    expect(run.stderr).toBe('Given.js: the glossary option names no module to generate.\n');
  });

  test("fails with the reader's message, and no stack trace", async () => {
    const run = await given(project(['vitest.config.ts']), ['glossary']);
    expect(run).toEqual({
      code: 2,
      stdout: '',
      stderr: 'Given.js: the Vitest config fails to load.\n',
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

  test('takes the options of the adapters the project installs alone', async () => {
    const vitest = { ...reader(generating('pg.ts')), options: {} };
    const args = ['glossary', '--configLoader', 'native'];
    expect((await given(project([], { installed: false }), args, vitest)).stderr).toBe(
      USAGE.replace(' [--configLoader <bundle|runner|native>]', ''),
    );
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

  test(
    '`given skills install` copies the bundled skills into `.claude/skills`',
    scenario(),
    async () => {
      Given`a project without the bundled skills`;
      const root = mkdtempSync(join(tmpdir(), 'given-command-'));
      When`the ${Gj['Given command'].l} runs as \`given skills install\``;
      const result = await given(root, ['skills', 'install']);
      Then`it writes each bundled skill into \`.claude/skills\``;
      expect(result.code).toBe(0);
      expect(existsSync(join(root, '.claude', 'skills', 'given-js-example', 'SKILL.md'))).toBe(
        true,
      );
    },
  );

  test('needs no other adapter, even one whose command entry fails to load', async () => {
    const root = project([], { installed: 'without command' });
    expect((await given(root, ['skills', 'install'])).code).toBe(0);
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
    ['with an option of a runner', ['skills', 'install', '--configLoader', 'native']],
  ])('prints usage %s', async ([, args]) => {
    expect(await given(mkdtempSync(join(tmpdir(), 'given-command-')), args as string[])).toEqual({
      code: 2,
      stdout: '',
      stderr: USAGE,
    });
  });
});

describe('npx given report, citations and delta', () => {
  test.for(cases([{ command: 'report' }, { command: 'citations' }, { command: 'delta' }]))(
    'The {@Given command.l} hands $command to pytest-given with every argument as written',
    scenario(),
    async ({ command }) => {
      Given`a pytest-given that writes out the arguments it gets`;
      vi.stubEnv('PYTEST_GIVEN_COMMAND', `"${process.execPath}" "${fakePytestGiven}"`);
      const root = mkdtempSync(join(tmpdir(), 'given-command-'));
      When`the ${Gj['Given command'].l} runs as given ${command}, with arguments for pytest-given`;
      const args = [command, 'report.json', '--theme', 'dark', '-o', 'out.txt'];
      const result = await given(root, args);
      Then`pytest-given's command of that name gets every argument as written`;
      expect(result).toEqual({ code: 0, stdout: '', stderr: '' });
      expect(readFileSync(join(root, 'out.txt'), 'utf8')).toBe(args.join(' '));
    },
  );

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
