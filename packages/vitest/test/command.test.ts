import {
  copyFileSync,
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
import { givenCommand } from '@given-js/core';
import * as command from '../src/command.ts';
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
    exit.code = await givenCommand(args, { adapter: '@given-js/vitest', command, skills });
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

const skills = fileURLToPath(new URL('../skills/', import.meta.url));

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

  test('fails on a missing config file without a stack trace', async () => {
    const run = await given(project(withModule), [...glossaryArgs, '--config', 'nope.config.mjs']);
    expect(run.code).toBe(2);
    expect(run.stderr).toMatch(/^Given\.js: .*nope\.config\.mjs.*\n$/);
    expect(run.stderr).not.toMatch(/^\s+at /m);
  });
});

test('npx given skills install writes every skill the package bundles', async () => {
  const run = await given(mkdtempSync(join(tmpdir(), 'given-cli-')), ['skills', 'install']);
  expect(run.code).toBe(0);
  for (const skill of readdirSync(skills)) {
    expect(run.stdout).toContain(`wrote .claude/skills/${skill}/SKILL.md\n`);
  }
});
